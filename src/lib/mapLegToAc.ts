import acStatusData from "../data/ac-status.json";
import type { AcStatus, ScoreAs, TflLeg } from "./types";

interface AcLineEntry {
  label: string;
  acStatus: AcStatus;
  note?: string;
  scoreAs?: ScoreAs;
}

interface AcStatusDataset {
  lastVerified: string;
  source: string;
  lines: Record<string, AcLineEntry>;
  defaultForUnmappedMode: { acStatus: AcStatus; scoreAs: ScoreAs };
}

const dataset = acStatusData as AcStatusDataset;

export interface AcLookupResult {
  acStatus: AcStatus;
  scoreAs: ScoreAs; // "unknown" always resolves to "none" here
  label: string;
}

// Collapse an entry's declared acStatus into a concrete score bucket.
// An explicit `scoreAs` (used by DLR / the default) wins; otherwise "unknown"
// fails safe to "none" and everything else scores as itself.
function resolveScoreAs(entry: {
  acStatus: AcStatus;
  scoreAs?: ScoreAs;
}): ScoreAs {
  if (entry.scoreAs) return entry.scoreAs;
  if (entry.acStatus === "unknown") return "none";
  return entry.acStatus;
}

/**
 * Resolve a single TfL journey leg to its air-conditioning status.
 *
 * Resolution order (§2):
 *   1. leg.routeOptions[0].lineIdentifier.id  (preferred — TfL line id)
 *   2. leg.mode.id                            (fallback for bus/dlr/etc.)
 * If neither resolves to a known key, warn (so dataset gaps surface during
 * testing) and fall back to defaultForUnmappedMode.
 */
export function mapLegToAc(tflLeg: TflLeg): AcLookupResult {
  const lineId = tflLeg.routeOptions?.[0]?.lineIdentifier?.id;
  const modeId = tflLeg.mode?.id;

  const key = lineId ?? modeId;

  if (key && Object.prototype.hasOwnProperty.call(dataset.lines, key)) {
    const entry = dataset.lines[key];
    return {
      acStatus: entry.acStatus,
      scoreAs: resolveScoreAs(entry),
      label: entry.label,
    };
  }

  // Surface the gap loudly — this is the signal ac-status.json needs a manual
  // update, not something to paper over with a runtime guess.
  console.warn(
    `[mapLegToAc] unmapped leg — lineId=${String(lineId)} modeId=${String(
      modeId,
    )}; falling back to defaultForUnmappedMode`,
  );

  const fallback = dataset.defaultForUnmappedMode;
  return {
    acStatus: fallback.acStatus,
    scoreAs: resolveScoreAs(fallback),
    label: modeId ? `Unknown (${modeId})` : "Unknown",
  };
}

export const AC_DATASET_LAST_VERIFIED = dataset.lastVerified;
export const AC_DATASET_SOURCE = dataset.source;
