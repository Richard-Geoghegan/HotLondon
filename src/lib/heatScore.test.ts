import { describe, expect, it } from "vitest";
import {
  coolnessScore,
  heatScoreForJourney,
  WALK_WEIGHT_BY_SEVERITY,
  WEIGHTS,
} from "./heatScore";
import { getRankedJourneys } from "./tflClient";
import type { TflJourney, TflLeg } from "./types";

// --- test fixtures ----------------------------------------------------------

// Build a leg with a duration expressed via departure/arrival timestamps so
// legMinutes() exercises its primary (timestamp) path.
function leg(opts: {
  mode: string;
  lineId?: string;
  minutes: number;
  start?: string;
}): TflLeg {
  const startMs = opts.start ? Date.parse(opts.start) : Date.parse("2026-07-29T12:00:00");
  const endMs = startMs + opts.minutes * 60000;
  return {
    mode: { id: opts.mode, name: opts.mode },
    routeOptions: opts.lineId
      ? [{ lineIdentifier: { id: opts.lineId, name: opts.lineId } }]
      : undefined,
    departureTime: new Date(startMs).toISOString().slice(0, 19),
    arrivalTime: new Date(endMs).toISOString().slice(0, 19),
    duration: opts.minutes,
  };
}

function journey(legs: TflLeg[]): TflJourney {
  return { legs };
}

describe("heatScoreForJourney", () => {
  it("scores an all-AC (full) journey near zero", () => {
    const j = journey([
      leg({ mode: "elizabeth-line", lineId: "elizabeth", minutes: 20 }),
      leg({ mode: "tube", lineId: "district", minutes: 10 }),
    ]);
    const result = heatScoreForJourney(j, "amber");
    // 20*0.05 + 10*0.05 = 1.5 — far below any bus/tube-heavy journey.
    expect(result.heatScore).toBeCloseTo(1.5, 5);
    expect(result.totalMinutes).toBe(30);
    expect(result.breakdown).toHaveLength(2);
  });

  it("scores an all-bus journey highest (bus weight applied)", () => {
    const j = journey([leg({ mode: "bus", lineId: undefined, minutes: 30 })]);
    const result = heatScoreForJourney(j, "calm");
    // bus resolves acStatus none but uses the elevated bus weight.
    expect(result.heatScore).toBeCloseTo(30 * WEIGHTS.bus, 5);
    expect(result.breakdown[0].acStatus).toBe("none");
  });

  it("applies severity-scaled walking weight", () => {
    const j = journey([leg({ mode: "walking", minutes: 10 })]);
    const calm = heatScoreForJourney(j, "calm");
    const red = heatScoreForJourney(j, "red");
    expect(calm.heatScore).toBeCloseTo(10 * WALK_WEIGHT_BY_SEVERITY.calm, 5);
    expect(red.heatScore).toBeCloseTo(10 * WALK_WEIGHT_BY_SEVERITY.red, 5);
    expect(red.heatScore).toBeGreaterThan(calm.heatScore);
  });

  it("ranks a deep-tube journey hotter than a sub-surface one", () => {
    const tube = heatScoreForJourney(
      journey([leg({ mode: "tube", lineId: "central", minutes: 20 })]),
      "amber",
    );
    const subSurface = heatScoreForJourney(
      journey([leg({ mode: "tube", lineId: "district", minutes: 20 })]),
      "amber",
    );
    expect(tube.heatScore).toBeGreaterThan(subSurface.heatScore);
  });
});

describe("coolnessScore", () => {
  it("scores a fully air-conditioned journey ~100", () => {
    const j = journey([leg({ mode: "tube", lineId: "district", minutes: 20 })]);
    expect(coolnessScore(heatScoreForJourney(j, "amber"))).toBeGreaterThanOrEqual(95);
  });

  it("scores an all-bus journey ~0", () => {
    const j = journey([leg({ mode: "bus", minutes: 20 })]);
    expect(coolnessScore(heatScoreForJourney(j, "calm"))).toBeLessThanOrEqual(5);
  });

  it("ranks a sub-surface journey cooler than a deep-tube one", () => {
    const sub = coolnessScore(
      heatScoreForJourney(journey([leg({ mode: "tube", lineId: "district", minutes: 20 })]), "amber"),
    );
    const deep = coolnessScore(
      heatScoreForJourney(journey([leg({ mode: "tube", lineId: "central", minutes: 20 })]), "amber"),
    );
    expect(sub).toBeGreaterThan(deep);
  });

  it("is duration-independent (same mix, different length → same coolness)", () => {
    const short = coolnessScore(
      heatScoreForJourney(journey([leg({ mode: "tube", lineId: "central", minutes: 10 })]), "amber"),
    );
    const long = coolnessScore(
      heatScoreForJourney(journey([leg({ mode: "tube", lineId: "central", minutes: 40 })]), "amber"),
    );
    expect(short).toBe(long);
  });
});

describe("getRankedJourneys", () => {
  it("picks the fastest by time and a cooler alternative within the walk budget", () => {
    const fast = journey([leg({ mode: "tube", lineId: "central", minutes: 20 })]); // hot, 20 min
    const cool = journey([
      leg({ mode: "elizabeth-line", lineId: "elizabeth", minutes: 25 }), // cool, 25 min
    ]);
    const ranked = getRankedJourneys([fast, cool], "amber", 15);
    expect(ranked.fastestJourney.score.totalMinutes).toBe(20);
    expect(ranked.coolJourney.score.totalMinutes).toBe(25);
    expect(ranked.noCoolerOptionFound).toBe(false);
    // The cool option really is cooler.
    expect(ranked.coolJourney.score.heatScore).toBeLessThan(
      ranked.fastestJourney.score.heatScore,
    );
  });

  it("sets noCoolerOptionFound when the fastest route is already fully AC", () => {
    const fast = journey([leg({ mode: "elizabeth-line", lineId: "elizabeth", minutes: 20 })]);
    const slowerHot = journey([leg({ mode: "tube", lineId: "central", minutes: 28 })]);
    const ranked = getRankedJourneys([fast, slowerHot], "red", 15);
    expect(ranked.noCoolerOptionFound).toBe(true);
    // When nothing cooler exists, the cool card falls back to the fastest.
    expect(ranked.coolJourney.score.heatScore).toBe(
      ranked.fastestJourney.score.heatScore,
    );
  });

  it("excludes an out-of-budget cooler journey", () => {
    const fast = journey([leg({ mode: "tube", lineId: "central", minutes: 20 })]);
    const coolButSlow = journey([
      leg({ mode: "elizabeth-line", lineId: "elizabeth", minutes: 40 }), // +20 > 15 budget
    ]);
    const ranked = getRankedJourneys([fast, coolButSlow], "amber", 15);
    // The cooler journey is out of budget, so nothing cooler is offered.
    expect(ranked.noCoolerOptionFound).toBe(true);
  });

  it("de-duplicates identical journeys", () => {
    const a = journey([leg({ mode: "tube", lineId: "central", minutes: 20, start: "2026-07-29T12:00:00" })]);
    const b = journey([leg({ mode: "tube", lineId: "central", minutes: 20, start: "2026-07-29T12:00:00" })]);
    const ranked = getRankedJourneys([a, b], "amber", 15);
    // Both collapse to one; the fastest and cool are the same single journey.
    expect(ranked.fastestJourney.score.totalMinutes).toBe(20);
    expect(ranked.noCoolerOptionFound).toBe(true);
  });
});
