import type { HeatStatusResponse, Severity } from "./types";

// The heat-status function reports UKHSA-style severity ("none"|"yellow"|
// "amber"|"red"). Our app's internal Severity uses "calm" in place of "none"
// (UKHSA has no green tier — "calm" is our own no-active-alert state, §3.3).
export function severityFromStatus(
  status: HeatStatusResponse["severity"],
): Severity {
  return status === "none" ? "calm" : status;
}

// The value written to <html data-heat="…"> is exactly the internal Severity.
export function dataHeatFor(severity: Severity): Severity {
  return severity;
}

/**
 * Apply the current severity to the document root so every CSS custom property
 * (§3.3) and the map tint filter (§3.6) switch in lockstep. Idempotent.
 */
export function applyHeatTheme(severity: Severity): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-heat", dataHeatFor(severity));
}

// Human-facing label for the severity badge.
export const SEVERITY_LABEL: Record<Severity, string> = {
  calm: "No heat alert",
  yellow: "Yellow heat alert",
  amber: "Amber heat alert",
  red: "Red heat alert",
};

// Which pixel sprite fronts a given severity (§3.4): ice when it's coolish,
// flame once it's genuinely hot.
export const SEVERITY_SPRITE: Record<Severity, "ice" | "flame"> = {
  calm: "ice",
  yellow: "ice",
  amber: "flame",
  red: "flame",
};
