import type { TflJourney } from "../lib/types";

// Hardcoded fixture journeys for P2 static design work and offline dev — a
// realistic Oxford Circus → Liverpool Street pair. Real coordinates so the map
// (§3.6) renders a believable route with no API keys configured. App falls back
// to these when the journey function returns nothing (e.g. missing TfL keys).

const ISO = (t: string) => `2026-07-29T${t}:00`;

// Fastest (hot): Central line, deep tube, no AC.
export const FIXTURE_FASTEST: TflJourney = {
  duration: 12,
  legs: [
    {
      duration: 12,
      departureTime: ISO("14:05"),
      arrivalTime: ISO("14:17"),
      mode: { id: "tube", name: "Tube" },
      routeOptions: [{ lineIdentifier: { id: "central", name: "Central" } }],
      instruction: { summary: "Central line to Liverpool Street" },
      path: {
        lineString:
          "[[51.5154,-0.1410],[51.5165,-0.1310],[51.5171,-0.1200],[51.5178,-0.1080],[51.5178,-0.0880],[51.5178,-0.0810]]",
      },
      departurePoint: { commonName: "Oxford Circus", lat: 51.5154, lon: -0.141 },
      arrivalPoint: { commonName: "Liverpool Street", lat: 51.5178, lon: -0.081 },
    },
  ],
};

// Cool: short walk + Elizabeth line (full AC).
export const FIXTURE_COOL: TflJourney = {
  duration: 15,
  legs: [
    {
      duration: 6,
      departureTime: ISO("14:05"),
      arrivalTime: ISO("14:11"),
      mode: { id: "walking", name: "Walk" },
      instruction: { summary: "Walk to Tottenham Court Road" },
      path: {
        lineString: "[[51.5154,-0.1410],[51.5162,-0.1345],[51.5165,-0.1308]]",
      },
      departurePoint: { commonName: "Oxford Circus", lat: 51.5154, lon: -0.141 },
      arrivalPoint: { commonName: "Tottenham Court Road", lat: 51.5165, lon: -0.1308 },
    },
    {
      duration: 9,
      departureTime: ISO("14:13"),
      arrivalTime: ISO("14:22"),
      mode: { id: "elizabeth-line", name: "Elizabeth line" },
      routeOptions: [{ lineIdentifier: { id: "elizabeth", name: "Elizabeth line" } }],
      instruction: { summary: "Elizabeth line to Liverpool Street" },
      path: {
        lineString:
          "[[51.5165,-0.1308],[51.5171,-0.1180],[51.5176,-0.1000],[51.5178,-0.0810]]",
      },
      departurePoint: { commonName: "Tottenham Court Road", lat: 51.5165, lon: -0.1308 },
      arrivalPoint: { commonName: "Liverpool Street", lat: 51.5178, lon: -0.081 },
    },
  ],
};

// A Google-ish "fastest transit" journey for the comparison strip — same
// Central line pick Google would return.
export const FIXTURE_GOOGLE: TflJourney = {
  legs: [
    {
      duration: 3,
      mode: { id: "walking", name: "Walk" },
      instruction: { summary: "Walk to Oxford Circus" },
    },
    {
      departureTime: ISO("14:05"),
      arrivalTime: ISO("14:17"),
      mode: { id: "tube", name: "SUBWAY" },
      routeOptions: [{ lineIdentifier: { id: "central", name: "Central" } }],
      instruction: { summary: "Central" },
    },
  ],
};

export const FIXTURE_JOURNEYS = [FIXTURE_FASTEST, FIXTURE_COOL];
