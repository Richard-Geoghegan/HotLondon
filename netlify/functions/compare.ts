import type { Handler } from "@netlify/functions";
import acStatusData from "../../src/data/ac-status.json";

// GET /.netlify/functions/compare?origin=…&destination=…&departureTime=…
// Calls Google Directions (transit) and transforms routes[0].legs[0].steps[]
// into the SAME journey shape heatScoreForJourney expects (§6.2), so the
// frontend can run one shared scoring function over both TfL and Google.

const GOOGLE_BASE = "https://maps.googleapis.com/maps/api/directions/json";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

interface AcLineEntry {
  label: string;
  acStatus: string;
}
const LINES = (acStatusData as { lines: Record<string, AcLineEntry> }).lines;

// Reverse lookup: Google exposes a human line name (short_name), not TfL's
// internal id. Match it case-insensitively against ac-status.json labels.
function resolveLineIdFromLabel(shortName: string): string | undefined {
  const needle = shortName.trim().toLowerCase();
  if (!needle) return undefined;
  for (const [key, entry] of Object.entries(LINES)) {
    const label = entry.label.toLowerCase();
    if (label.includes(needle) || needle.includes(label)) return key;
  }
  return undefined;
}

// Google vehicle type -> a TfL-ish mode.id (only "bus"/"tube"/"walking" affect
// scoring; the rest are cosmetic).
function modeIdFromVehicleType(vehicleType?: string): string {
  switch (vehicleType) {
    case "BUS":
    case "INTERCITY_BUS":
    case "TROLLEYBUS":
      return "bus";
    case "SUBWAY":
    case "METRO_RAIL":
      return "tube";
    case "TRAM":
    case "LIGHT_RAIL":
      return "tram";
    case "HEAVY_RAIL":
    case "COMMUTER_TRAIN":
    case "RAIL":
      return "national-rail";
    default:
      return "transit";
  }
}

function isoFromEpochSeconds(sec?: number): string | undefined {
  if (typeof sec !== "number") return undefined;
  return new Date(sec * 1000).toISOString().slice(0, 19);
}

interface GoogleStep {
  travel_mode?: string;
  duration?: { value?: number };
  transit_details?: {
    line?: { short_name?: string; name?: string; vehicle?: { type?: string } };
    departure_time?: { value?: number };
    arrival_time?: { value?: number };
  };
}

export const handler: Handler = async (event) => {
  const origin = event.queryStringParameters?.origin;
  const destination = event.queryStringParameters?.destination;
  const departureTime = event.queryStringParameters?.departureTime;

  if (!origin || !destination) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "missing_origin_or_destination" }),
    };
  }

  const key = process.env.GOOGLE_MAPS_API_KEY ?? "";

  const url = new URL(GOOGLE_BASE);
  url.searchParams.set("origin", origin);
  url.searchParams.set("destination", destination);
  url.searchParams.set("mode", "transit");
  if (departureTime) url.searchParams.set("departure_time", departureTime);
  if (key) url.searchParams.set("key", key);

  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "google_unavailable" }),
    };
  }

  if (!res.ok) {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "google_unavailable" }),
    };
  }

  const data = (await res.json()) as {
    status?: string;
    routes?: { legs?: { steps?: GoogleStep[] }[] }[];
  };

  if (data.status !== "OK" || !data.routes?.[0]?.legs?.[0]) {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "google_unavailable", googleStatus: data.status }),
    };
  }

  const steps = data.routes[0].legs[0].steps ?? [];

  // Build a TflJourney-shaped object so the frontend's shared scorer works.
  const legs = steps.map((step) => {
    if (step.travel_mode === "WALKING") {
      return {
        mode: { id: "walking", name: "Walk" },
        duration: step.duration?.value ? Math.round(step.duration.value / 60) : 0,
      };
    }
    const td = step.transit_details;
    const shortName = td?.line?.short_name ?? td?.line?.name ?? "";
    const lineId = resolveLineIdFromLabel(shortName);
    const modeId = modeIdFromVehicleType(td?.line?.vehicle?.type);
    return {
      mode: { id: modeId, name: td?.line?.vehicle?.type ?? "Transit" },
      routeOptions: lineId
        ? [{ lineIdentifier: { id: lineId, name: shortName } }]
        : [{ lineIdentifier: { name: shortName } }],
      departureTime: isoFromEpochSeconds(td?.departure_time?.value),
      arrivalTime: isoFromEpochSeconds(td?.arrival_time?.value),
      instruction: { summary: shortName },
    };
  });

  return {
    statusCode: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify({ source: "google", journey: { legs } }),
  };
};
