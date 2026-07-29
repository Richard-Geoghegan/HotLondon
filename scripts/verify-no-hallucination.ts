/**
 * §7 — no-hallucination gate. Calls the REAL journey function (not a mock) for
 * four fixed pairs and runs every transit leg through mapLegToAc. If any leg
 * falls through to defaultForUnmappedMode, that's the signal ac-status.json
 * needs a manual update — the script fails loudly (non-zero exit) rather than
 * letting a guessed AC status ship.
 *
 * Requires the functions to be reachable. Point VERIFY_BASE_URL at a running
 * `netlify dev` (default) or a deployed site.
 *   VERIFY_BASE_URL=https://your-site.netlify.app npm run verify
 */
import { mapLegToAc } from "../src/lib/mapLegToAc";
import type { TflJourney, TflJourneyResults, TflLeg } from "../src/lib/types";

const BASE_URL = process.env.VERIFY_BASE_URL ?? "http://localhost:8888";

const TEST_PAIRS = [
  {
    from: "Oxford Circus Underground Station",
    to: "Liverpool Street Underground Station",
    expectNote:
      "mixed AC/no-AC — Central line (none) vs Elizabeth/sub-surface (full) should both appear as options",
  },
  {
    from: "Paddington Underground Station",
    to: "Baker Street Underground Station",
    expectNote: "sub-surface heavy — expect at least one 'full' AC leg",
  },
  {
    from: "Peckham Rye Station",
    to: "Whitechapel Underground Station",
    expectNote: "Overground-heavy — expect 'partial' AC legs",
  },
  {
    from: "Brixton Underground Station",
    to: "Elephant & Castle Underground Station",
    expectNote:
      "bus-plausible route — if a bus leg appears, confirm it scores as 'none'/bus-weighted, not silently dropped",
  },
];

async function fetchJourneys(from: string, to: string): Promise<TflJourney[]> {
  const params = new URLSearchParams({ from, to });
  const url = `${BASE_URL}/.netlify/functions/journey?${params.toString()}`;
  const res = await fetch(url);
  if (res.status === 300) {
    throw new Error(
      `Disambiguation (300) for "${from}" → "${to}"; use exact station names in TEST_PAIRS.`,
    );
  }
  if (!res.ok) {
    throw new Error(`journey function returned ${res.status} for "${from}" → "${to}"`);
  }
  const body = (await res.json()) as TflJourneyResults;
  return body.journeys ?? [];
}

async function main() {
  let totalWarnings = 0;
  let totalLegs = 0;

  // Capture any console.warn emitted by mapLegToAc — that IS the miss signal.
  const originalWarn = console.warn;

  for (const pair of TEST_PAIRS) {
    console.log(`\n▶ ${pair.from} → ${pair.to}`);
    console.log(`  expect: ${pair.expectNote}`);

    let journeys: TflJourney[];
    try {
      journeys = await fetchJourneys(pair.from, pair.to);
    } catch (err) {
      console.error(`  ✖ ${(err as Error).message}`);
      totalWarnings++;
      continue;
    }

    if (journeys.length === 0) {
      console.error("  ✖ no journeys returned — TfL response shape may have changed");
      totalWarnings++;
      continue;
    }

    const captured: string[] = [];
    console.warn = (...args: unknown[]) => {
      captured.push(args.map(String).join(" "));
    };

    for (const journey of journeys) {
      for (const leg of journey.legs ?? ([] as TflLeg[])) {
        // Walking legs are handled separately in heatScore and are not scored
        // via mapLegToAc — skip them so they don't count as misses.
        if (leg.mode?.id === "walking") continue;
        totalLegs++;
        mapLegToAc(leg);
      }
    }

    console.warn = originalWarn;

    if (captured.length > 0) {
      totalWarnings += captured.length;
      console.error(`  ✖ ${captured.length} unmapped leg(s):`);
      for (const line of captured) console.error(`     ${line}`);
    } else {
      console.log(`  ✓ all ${journeys.length} journey(s) fully mapped`);
    }
  }

  console.warn = originalWarn;
  console.log(`\nChecked ${totalLegs} transit legs across ${TEST_PAIRS.length} pairs.`);

  if (totalWarnings > 0) {
    console.error(`\n✖ FAIL — ${totalWarnings} problem(s). Update src/data/ac-status.json.`);
    process.exit(1);
  }
  console.log("\n✓ PASS — no unmapped legs. Safe to deploy.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
