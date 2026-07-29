// Shared types for the whole app (frontend + Netlify functions).
// TfL leg shape mirrors the documented Journey Planner schema (§6.1); optional
// fields really are optional on some legs, so keep them optional here.

export type AcStatus = "full" | "partial" | "none" | "unknown";
export type ScoreAs = "full" | "partial" | "none";

// Live heat severity tiers used across theming (§3.3) and walking weights (§4).
export type Severity = "calm" | "yellow" | "amber" | "red";

// ---- TfL Journey Planner response shapes ----------------------------------

export interface TflLineIdentifier {
  id?: string;
  name?: string;
}

export interface TflRouteOption {
  lineIdentifier?: TflLineIdentifier;
  name?: string;
}

export interface TflMode {
  id?: string; // e.g. "tube", "bus", "walking", "elizabeth-line", "dlr"
  name?: string;
}

export interface TflStopPoint {
  commonName?: string;
  lat?: number;
  lon?: number;
}

export interface TflPath {
  // JSON-encoded string of [lat, lon] pairs tracing this leg's geometry.
  lineString?: string;
}

export interface TflInstruction {
  summary?: string;
  detailed?: string;
}

export interface TflLeg {
  duration?: number; // minutes, as reported by TfL
  departureTime?: string; // ISO-ish local datetime
  arrivalTime?: string;
  mode?: TflMode;
  routeOptions?: TflRouteOption[];
  instruction?: TflInstruction;
  path?: TflPath;
  departurePoint?: TflStopPoint;
  arrivalPoint?: TflStopPoint;
}

export interface TflJourney {
  startDateTime?: string;
  arrivalDateTime?: string;
  duration?: number; // total minutes
  legs: TflLeg[];
}

export interface TflJourneyResults {
  journeys?: TflJourney[];
  // Present on a 300 disambiguation response.
  fromLocationDisambiguation?: TflDisambiguation;
  toLocationDisambiguation?: TflDisambiguation;
}

export interface TflDisambiguationOption {
  parameterValue?: string;
  uri?: string;
  place?: {
    commonName?: string;
    lat?: number;
    lon?: number;
  };
}

export interface TflDisambiguation {
  disambiguationOptions?: TflDisambiguationOption[];
  matchStatus?: string;
}

// ---- Scoring shapes (§4) ---------------------------------------------------

export interface HeatBreakdownEntry {
  legMode: string;
  minutes: number;
  acStatus: AcStatus;
  contribution: number;
}

export interface HeatScoreResult {
  heatScore: number;
  totalMinutes: number;
  breakdown: HeatBreakdownEntry[];
}

// A journey plus its computed score — what RouteCard renders.
export interface ScoredJourney {
  journey: TflJourney;
  score: HeatScoreResult;
}

export interface RankedJourneys {
  fastestJourney: ScoredJourney;
  coolJourney: ScoredJourney;
  noCoolerOptionFound: boolean;
  walkBudgetMinutes: number;
}

// ---- heat-status function response (§6.3) ----------------------------------

export interface HeatStatusResponse {
  severity: "none" | "yellow" | "amber" | "red";
  tempC: number;
  source: "ukhsa" | "open-meteo-fallback";
}
