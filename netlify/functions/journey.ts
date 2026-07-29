import type { Handler } from "@netlify/functions";

// GET /.netlify/functions/journey?from=…&to=…&mode=…
// Relays TfL's Journey Planner response verbatim (§6.1). Critically, it does
// NOT strip leg.path / departurePoint / arrivalPoint — RouteMap depends on them
// and there is no fallback source for that geometry.

const TFL_BASE = "https://api.tfl.gov.uk/Journey/JourneyResults";

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

export const handler: Handler = async (event) => {
  const from = event.queryStringParameters?.from;
  const to = event.queryStringParameters?.to;
  const mode = event.queryStringParameters?.mode;

  if (!from || !to) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "missing_from_or_to" }),
    };
  }

  const appId = process.env.TFL_APP_ID ?? "";
  const appKey = process.env.TFL_APP_KEY ?? "";

  const url = new URL(
    `${TFL_BASE}/${encodeURIComponent(from)}/to/${encodeURIComponent(to)}`,
  );
  if (appId) url.searchParams.set("app_id", appId);
  if (appKey) url.searchParams.set("app_key", appKey);
  if (mode) url.searchParams.set("mode", mode);

  let tflRes: Response;
  try {
    tflRes = await fetch(url.toString());
  } catch {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "tfl_unavailable" }),
    };
  }

  const text = await tflRes.text();

  // 300 = disambiguation. Pass the body straight through so the frontend can
  // show a picker; never silently pick the first option.
  if (tflRes.status === 300) {
    return { statusCode: 300, headers: JSON_HEADERS, body: text };
  }

  // TfL server-side / upstream failure.
  if (tflRes.status >= 500) {
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: "tfl_unavailable" }),
    };
  }

  // Other non-2xx (e.g. 4xx bad input) — forward status and body so the client
  // can surface a useful message.
  if (!tflRes.ok) {
    return { statusCode: tflRes.status, headers: JSON_HEADERS, body: text };
  }

  return { statusCode: 200, headers: JSON_HEADERS, body: text };
};
