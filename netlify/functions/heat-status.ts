import type { Handler } from "@netlify/functions";

// GET /.netlify/functions/heat-status
// Returns { severity, tempC, source } (§6.3). Tries UKHSA's heat-alert metric
// first; always fetches Open-Meteo too as a cross-check / fallback. Response is
// cached in-module for 10 minutes (functions are typically warm-reused).

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

interface HeatStatus {
  severity: "none" | "yellow" | "amber" | "red";
  tempC: number;
  source: "ukhsa" | "open-meteo-fallback";
}

// Module-level cache — survives warm invocations, harmlessly empty on cold start.
let cache: { data: HeatStatus; expiresAt: number } | null = null;
const CACHE_MS = 10 * 60 * 1000;

const UKHSA_ROOT = "https://api.ukhsa-dashboard.data.gov.uk";
const UKHSA_DEFAULT_METRIC_PATH =
  "/themes/environmental_hazards/sub_themes/weather_alerts/topics/heat/geography_types/Government_Office_Region/geographies/London/metrics/heat-alert_headline_matrixNumber";

const OPEN_METEO =
  "https://api.open-meteo.com/v1/forecast?latitude=51.5074&longitude=-0.1278&current=temperature_2m";

// Derive a severity tier from a live temperature (§6.3 fallback thresholds).
function severityFromTemp(tempC: number): HeatStatus["severity"] {
  if (tempC < 22) return "none";
  if (tempC < 27) return "yellow";
  if (tempC < 32) return "amber";
  return "red";
}

// UKHSA heat alerts are published as a "matrix number" (1–16); the headline
// alert level maps roughly onto yellow/amber/red as the number climbs.
function severityFromMatrixNumber(n: number): HeatStatus["severity"] {
  if (n <= 0) return "none";
  if (n <= 4) return "yellow";
  if (n <= 9) return "amber";
  return "red";
}

async function fetchOpenMeteoTemp(): Promise<number | null> {
  try {
    const res = await fetch(OPEN_METEO);
    if (!res.ok) return null;
    const data = (await res.json()) as { current?: { temperature_2m?: number } };
    const t = data.current?.temperature_2m;
    return typeof t === "number" ? t : null;
  } catch {
    return null;
  }
}

async function fetchUkhsaMatrix(): Promise<number | null> {
  const path = process.env.UKHSA_METRIC_PATH || UKHSA_DEFAULT_METRIC_PATH;
  try {
    const res = await fetch(`${UKHSA_ROOT}${path}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: { metric_value?: number; value?: number }[];
    };
    // Take the most recent datapoint's value.
    const results = data.results ?? [];
    const latest = results[results.length - 1];
    const value = latest?.metric_value ?? latest?.value;
    return typeof value === "number" ? value : null;
  } catch {
    return null;
  }
}

async function computeStatus(): Promise<HeatStatus> {
  // Always get a live temperature — it's the fallback and a sanity cross-check.
  const [matrix, tempC] = await Promise.all([
    fetchUkhsaMatrix(),
    fetchOpenMeteoTemp(),
  ]);

  const resolvedTemp = tempC ?? 0;

  if (matrix !== null) {
    return {
      severity: severityFromMatrixNumber(matrix),
      tempC: resolvedTemp,
      source: "ukhsa",
    };
  }

  return {
    severity: severityFromTemp(resolvedTemp),
    tempC: resolvedTemp,
    source: "open-meteo-fallback",
  };
}

export const handler: Handler = async () => {
  const now = Date.now();
  if (cache && cache.expiresAt > now) {
    return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify(cache.data) };
  }

  const data = await computeStatus();
  cache = { data, expiresAt: now + CACHE_MS };

  return { statusCode: 200, headers: JSON_HEADERS, body: JSON.stringify(data) };
};
