import { mapLegToAc } from "./mapLegToAc";
import type {
  HeatBreakdownEntry,
  HeatScoreResult,
  Severity,
  TflJourney,
  TflLeg,
} from "./types";

// Per-category heat weight. Lower = cooler journey (§4).
export const WEIGHTS = {
  full: 0.05,
  partial: 0.6,
  none: 1.0,
  bus: 1.15, // buses resolve acStatus "none" but carry extra traffic/engine heat
} as const;

// Walking weight scales with live severity, not fixed — a walk that's pleasant
// on a calm day is punishing under a red alert (§4).
export const WALK_WEIGHT_BY_SEVERITY: Record<Severity, number> = {
  calm: 0.2,
  yellow: 0.4,
  amber: 0.65,
  red: 0.9,
} as const;

const MODE_WALKING = "walking";
const MODE_BUS = "bus";

// Duration of a single leg in minutes. Prefer the actual timestamps (so the
// score tracks reality); fall back to leg.duration when a timestamp is missing.
function legMinutes(leg: TflLeg): number {
  const dep = leg.departureTime ? Date.parse(leg.departureTime) : NaN;
  const arr = leg.arrivalTime ? Date.parse(leg.arrivalTime) : NaN;
  if (!Number.isNaN(dep) && !Number.isNaN(arr) && arr >= dep) {
    return (arr - dep) / 60000;
  }
  return typeof leg.duration === "number" ? leg.duration : 0;
}

/**
 * Compute the heat score for a whole journey at the current severity (§4).
 * Lower heatScore = cooler. Walking legs use the severity-scaled weight; bus
 * legs use the elevated bus weight; everything else uses its AC-category weight.
 */
export function heatScoreForJourney(
  journey: TflJourney,
  severity: Severity,
): HeatScoreResult {
  const breakdown: HeatBreakdownEntry[] = [];
  let heatScore = 0;
  let totalMinutes = 0;

  for (const leg of journey.legs ?? []) {
    const minutes = legMinutes(leg);
    totalMinutes += minutes;

    const modeId = leg.mode?.id;

    if (modeId === MODE_WALKING) {
      const contribution = minutes * WALK_WEIGHT_BY_SEVERITY[severity];
      heatScore += contribution;
      breakdown.push({
        legMode: MODE_WALKING,
        minutes,
        acStatus: "none", // walking has no AC concept; shown as-is in the UI
        contribution,
      });
      continue;
    }

    const ac = mapLegToAc(leg);
    const isBus = modeId === MODE_BUS;
    const weight = ac.scoreAs === "none" && isBus ? WEIGHTS.bus : WEIGHTS[ac.scoreAs];
    const contribution = minutes * weight;
    heatScore += contribution;

    breakdown.push({
      legMode: modeId ?? "unknown",
      minutes,
      acStatus: ac.acStatus,
      contribution,
    });
  }

  return { heatScore, totalMinutes, breakdown };
}

// Coolest and hottest possible per-minute heat intensity, used to normalise a
// journey's heat into a 0–100 "coolness" figure (all-full-AC ≈ 100, all-bus ≈ 0).
export const COOLNESS_MIN_WEIGHT = WEIGHTS.full; // 0.05 — coolest per minute
export const COOLNESS_MAX_WEIGHT = WEIGHTS.bus; // 1.15 — hottest per minute

/**
 * A duration-independent 0–100 coolness score for a journey: how air-conditioned
 * the ride is per minute, regardless of how long it is. 100 = fully AC the whole
 * way, 0 = as hot as an all-bus trip. This is what the UI visualises.
 */
export function coolnessScore(result: HeatScoreResult): number {
  if (result.totalMinutes <= 0) return 100;
  const avgWeight = result.heatScore / result.totalMinutes;
  const span = COOLNESS_MAX_WEIGHT - COOLNESS_MIN_WEIGHT;
  const hotFraction = (avgWeight - COOLNESS_MIN_WEIGHT) / span;
  const cool = 100 * (1 - hotFraction);
  return Math.max(0, Math.min(100, Math.round(cool)));
}
