import { heatScoreForJourney } from "./heatScore";
import type {
  RankedJourneys,
  ScoredJourney,
  Severity,
  TflDisambiguation,
  TflJourney,
  TflJourneyResults,
  TflLeg,
} from "./types";

const JOURNEY_ENDPOINT = "/.netlify/functions/journey";

// ---- fetch layer -----------------------------------------------------------

export interface JourneyOk {
  kind: "ok";
  journeys: TflJourney[];
}

export interface JourneyDisambiguation {
  kind: "disambiguation";
  fromLocationDisambiguation?: TflDisambiguation;
  toLocationDisambiguation?: TflDisambiguation;
}

export interface JourneyError {
  kind: "error";
  error: string;
}

export type JourneyFetchResult = JourneyOk | JourneyDisambiguation | JourneyError;

/**
 * Thin client over the journey Netlify function. Mirrors its three outcomes:
 * a normal result, a 300 disambiguation (frontend shows a picker), or an error.
 */
export async function fetchJourney(
  from: string,
  to: string,
  mode?: string,
): Promise<JourneyFetchResult> {
  const params = new URLSearchParams({ from, to });
  if (mode) params.set("mode", mode);

  let res: Response;
  try {
    res = await fetch(`${JOURNEY_ENDPOINT}?${params.toString()}`);
  } catch {
    return { kind: "error", error: "network" };
  }

  if (res.status === 300) {
    const body = (await res.json().catch(() => ({}))) as TflJourneyResults;
    return {
      kind: "disambiguation",
      fromLocationDisambiguation: body.fromLocationDisambiguation,
      toLocationDisambiguation: body.toLocationDisambiguation,
    };
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { kind: "error", error: body.error ?? `http_${res.status}` };
  }

  const body = (await res.json()) as TflJourneyResults;
  return { kind: "ok", journeys: body.journeys ?? [] };
}

/**
 * The "cool route" trick (§5): TfL can't exclude a single line, so we call the
 * planner twice — once unrestricted (fastest) and once with modes restricted to
 * exclude buses (and, when the fastest leans on deep tube, tube too) — then
 * combine both journey lists for ranking.
 */
export async function fetchFastestAndCool(
  from: string,
  to: string,
): Promise<JourneyFetchResult> {
  const fastest = await fetchJourney(from, to);
  if (fastest.kind !== "ok") return fastest; // propagate error/disambiguation

  // Does the fastest route lean heavily on deep-tube (none-rated) lines?
  const heavyDeepTube = fastest.journeys.some((j) =>
    (j.legs ?? []).some((leg) => leg.mode?.id === "tube"),
  );

  // Cool-biased modes: always drop bus; drop tube too when the fastest depends
  // on it, forcing Elizabeth / sub-surface / Overground / walking alternatives.
  const coolModes = heavyDeepTube
    ? "elizabeth-line,overground,dlr,tram,national-rail,walking"
    : "tube,elizabeth-line,overground,dlr,tram,national-rail,walking";

  const cool = await fetchJourney(from, to, coolModes);
  const coolJourneys = cool.kind === "ok" ? cool.journeys : [];

  return { kind: "ok", journeys: [...fastest.journeys, ...coolJourneys] };
}

// ---- ranking layer (§4) ----------------------------------------------------

// Ordered signature of a journey used for de-duplication: (mode, lineId,
// departureTime) per leg.
function journeySignature(journey: TflJourney): string {
  return (journey.legs ?? [])
    .map((leg: TflLeg) => {
      const mode = leg.mode?.id ?? "?";
      const line = leg.routeOptions?.[0]?.lineIdentifier?.id ?? "-";
      const dep = leg.departureTime ?? "-";
      return `${mode}:${line}:${dep}`;
    })
    .join("|");
}

function dedupeJourneys(journeys: TflJourney[]): TflJourney[] {
  const seen = new Set<string>();
  const out: TflJourney[] = [];
  for (const j of journeys) {
    if (!j.legs || j.legs.length === 0) continue;
    const sig = journeySignature(j);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(j);
  }
  return out;
}

/**
 * Rank a combined journey list into a fastest (hot) route and the coolest route
 * within the walk budget (§4). When nothing cooler than the fastest exists
 * within budget, noCoolerOptionFound is set and coolJourney mirrors fastest so
 * callers can render a single card.
 */
export function getRankedJourneys(
  journeys: TflJourney[],
  severity: Severity,
  walkBudgetMinutes = 15,
): RankedJourneys | null {
  const unique = dedupeJourneys(journeys);
  if (unique.length === 0) return null;

  const scored: ScoredJourney[] = unique
    .map((journey) => ({ journey, score: heatScoreForJourney(journey, severity) }))
    // Sort by heatScore ascending (coolest first).
    .sort((a, b) => a.score.heatScore - b.score.heatScore);

  // Fastest = lowest total minutes, regardless of heat.
  const fastestJourney = scored.reduce((best, cur) =>
    cur.score.totalMinutes < best.score.totalMinutes ? cur : best,
  );

  const budgetCeiling = fastestJourney.score.totalMinutes + walkBudgetMinutes;

  // Coolest journey whose total time fits within fastest + walk budget.
  // `scored` is already sorted coolest-first, so the first in-budget entry wins.
  const bestWithinBudget =
    scored.find((s) => s.score.totalMinutes <= budgetCeiling) ?? fastestJourney;

  const noCoolerOptionFound =
    bestWithinBudget.score.heatScore >= fastestJourney.score.heatScore;

  return {
    fastestJourney,
    coolJourney: noCoolerOptionFound ? fastestJourney : bestWithinBudget,
    noCoolerOptionFound,
    walkBudgetMinutes,
  };
}
