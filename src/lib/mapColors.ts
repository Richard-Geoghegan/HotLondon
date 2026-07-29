import type { ScoreAs } from "./types";

// Fixed, semantic AC-status line colors for the route map (§3.6). These are
// independent of the current data-heat theme so the route stays legible in
// every severity tier. Keep these in sync with the pill chip colors below.
export const AC_LINE_COLOR: Record<ScoreAs, string> = {
  full: "#38bdf8", // ice blue
  partial: "#f59e0b", // amber
  none: "#ef4444", // flame red
};

export const WALKING_LINE_COLOR = "#333333";
export const WALKING_LINE_DASHARRAY: [number, number] = [2, 2];

export const TRANSIT_LINE_WIDTH = 4;
export const WALKING_LINE_WIDTH = 2;

// MapLibre "match" expression driving line-color from feature.properties.acStatus.
// Walking legs are tagged "walking" (not scored via mapLegToAc) and get the
// dashed grey treatment; everything else matches its AC bucket.
export const LINE_COLOR_MATCH_EXPRESSION = [
  "match",
  ["get", "acStatus"],
  "full",
  AC_LINE_COLOR.full,
  "partial",
  AC_LINE_COLOR.partial,
  "none",
  AC_LINE_COLOR.none,
  "walking",
  WALKING_LINE_COLOR,
  /* default */ AC_LINE_COLOR.none,
] as const;

// Tailwind-ish chip classes for the line-mode pills (§3.2 badge look). These
// mirror AC_LINE_COLOR but as background/text pairs for on-card chips.
export const AC_CHIP_CLASS: Record<ScoreAs | "walking", string> = {
  full: "bg-[#38bdf8] text-[#05202b]",
  partial: "bg-[#f59e0b] text-[#241a05]",
  none: "bg-[#ef4444] text-white",
  walking: "bg-[#333333] text-white",
};
