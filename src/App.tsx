import { useEffect, useMemo, useState } from "react";
import { HeatStatusStrip } from "./components/HeatStatusStrip";
import { RouteForm, type DisambiguationState } from "./components/RouteForm";
import { RouteCard } from "./components/RouteCard";
import { ComparisonStrip } from "./components/ComparisonStrip";
import { RouteMap } from "./components/RouteMap";
import { Footer } from "./components/Footer";
import { heatScoreForJourney } from "./lib/heatScore";
import { fetchFastestAndCool, getRankedJourneys } from "./lib/tflClient";
import { applyHeatTheme, severityFromStatus } from "./lib/theme";
import type {
  HeatStatusResponse,
  ScoredJourney,
  Severity,
  TflJourney,
} from "./lib/types";
import {
  FIXTURE_GOOGLE,
  FIXTURE_JOURNEYS,
} from "./data/fixtures";

export default function App() {
  // --- form state ---
  const [from, setFrom] = useState("Oxford Circus Underground Station");
  const [to, setTo] = useState("Liverpool Street Underground Station");
  // When a disambiguation option is picked, the box shows the station's name
  // (from/to) but these hold the numeric TfL StopPoint IDs actually sent to the
  // API. Null = send the typed text as-is. Typing again clears the resolution.
  const [fromResolved, setFromResolved] = useState<string | null>(null);
  const [toResolved, setToResolved] = useState<string | null>(null);
  const [walkBudget, setWalkBudget] = useState(15);

  // --- live heat ---
  const [status, setStatus] = useState<HeatStatusResponse | null>(null);
  const [severity, setSeverity] = useState<Severity>("calm");
  const [statusLoading, setStatusLoading] = useState(true);

  // --- routes (raw journeys are stored; scoring is derived so it re-runs when
  //     severity / walk budget change) ---
  const [rawJourneys, setRawJourneys] = useState<TflJourney[] | null>(FIXTURE_JOURNEYS);
  const [googleJourney, setGoogleJourney] = useState<TflJourney | null>(FIXTURE_GOOGLE);
  const [usingFixtures, setUsingFixtures] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [disambiguation, setDisambiguation] = useState<DisambiguationState | null>(null);

  const [activeRoute, setActiveRoute] = useState<"cool" | "fastest">("cool");

  // Keep <html data-heat> in sync with the current severity.
  useEffect(() => {
    applyHeatTheme(severity);
  }, [severity]);

  // Fetch live heat status once on mount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/.netlify/functions/heat-status");
        if (!res.ok) throw new Error("status");
        const body = (await res.json()) as HeatStatusResponse;
        if (cancelled) return;
        setStatus(body);
        setSeverity(severityFromStatus(body.severity));
      } catch {
        // Leave severity at "calm"; the UI still works fully offline.
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Derived ranking — re-runs when journeys, severity, or budget change.
  const ranked = useMemo(
    () => (rawJourneys ? getRankedJourneys(rawJourneys, severity, walkBudget) : null),
    [rawJourneys, severity, walkBudget],
  );

  const googleScored: ScoredJourney | null = useMemo(
    () =>
      googleJourney
        ? { journey: googleJourney, score: heatScoreForJourney(googleJourney, severity) }
        : null,
    [googleJourney, severity],
  );

  const mapJourney: TflJourney | null = useMemo(() => {
    if (!ranked) return null;
    return activeRoute === "fastest"
      ? ranked.fastestJourney.journey
      : ranked.coolJourney.journey;
  }, [ranked, activeRoute]);

  async function runCompare(origin: string, destination: string) {
    setGoogleLoading(true);
    setGoogleError(null);
    try {
      const params = new URLSearchParams({ origin, destination });
      const res = await fetch(`/.netlify/functions/compare?${params.toString()}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setGoogleError(body.error ?? `http_${res.status}`);
        return;
      }
      const body = (await res.json()) as { journey: TflJourney };
      setGoogleJourney(body.journey);
    } catch {
      setGoogleError("network");
    } finally {
      setGoogleLoading(false);
    }
  }

  async function runSearch(searchFrom: string, searchTo: string) {
    setLoading(true);
    setError(null);
    setDisambiguation(null);

    const result = await fetchFastestAndCool(searchFrom, searchTo);

    if (result.kind === "disambiguation") {
      setDisambiguation({
        from: result.fromLocationDisambiguation,
        to: result.toLocationDisambiguation,
      });
      setLoading(false);
      return;
    }

    if (result.kind === "error") {
      // Graceful demo fallback — likely missing TfL keys in local dev.
      setError(result.error);
      setRawJourneys(FIXTURE_JOURNEYS);
      setGoogleJourney(FIXTURE_GOOGLE);
      setUsingFixtures(true);
      setLoading(false);
      return;
    }

    if (result.journeys.length === 0) {
      setError("no_journeys");
      setLoading(false);
      return;
    }

    setRawJourneys(result.journeys);
    setUsingFixtures(false);
    setActiveRoute("cool");
    setLoading(false);

    void runCompare(searchFrom, searchTo);
  }

  // Typing clears any prior disambiguation resolution so the typed text is sent.
  function handleFromChange(v: string) {
    setFrom(v);
    setFromResolved(null);
  }
  function handleToChange(v: string) {
    setTo(v);
    setToResolved(null);
  }

  function handlePickDisambiguation(which: "from" | "to", value: string, label: string) {
    // Show the human name in the box, but send the resolved StopPoint ID.
    if (which === "from") {
      setFrom(label);
      setFromResolved(value);
      void runSearch(value, toResolved ?? to);
    } else {
      setTo(label);
      setToResolved(value);
      void runSearch(fromResolved ?? from, value);
    }
  }

  const showTwoCards = ranked && !ranked.noCoolerOptionFound;

  return (
    <div className="grid h-dvh w-full grid-rows-[auto_1fr_auto] overflow-hidden">
      <HeatStatusStrip severity={severity} status={status} loading={statusLoading} />

      <main className="grid min-h-0 grid-cols-1 lg:grid-cols-[360px_1fr]">
        {/* Left: form */}
        <div className="min-h-0 overflow-y-auto lg:overflow-hidden">
          <RouteForm
            from={from}
            to={to}
            walkBudget={walkBudget}
            loading={loading}
            onFromChange={handleFromChange}
            onToChange={handleToChange}
            onWalkBudgetChange={setWalkBudget}
            onSubmit={() => void runSearch(fromResolved ?? from, toResolved ?? to)}
            disambiguation={disambiguation}
            onPickDisambiguation={handlePickDisambiguation}
          />
        </div>

        {/* Right: results + comparison + map */}
        <div className="grid min-h-0 grid-rows-[auto_auto_1fr]">
          <section className="grid grid-cols-1 gap-0 p-3 pb-0 md:grid-cols-2">
            {ranked ? (
              <>
                <div
                  role="button"
                  tabIndex={0}
                  className={`cursor-pointer text-left ${activeRoute === "fastest" ? "ring-4 ring-black/20" : ""}`}
                  onClick={() => setActiveRoute("fastest")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setActiveRoute("fastest");
                  }}
                >
                  <div className="m-1">
                    <RouteCard
                      title="Fastest (hot) route"
                      badge="Fastest"
                      tone="hot"
                      scored={ranked.fastestJourney}
                    />
                  </div>
                </div>

                {showTwoCards ? (
                  <div
                    role="button"
                    tabIndex={0}
                    className={`cursor-pointer text-left ${activeRoute === "cool" ? "ring-4 ring-black/20" : ""}`}
                    onClick={() => setActiveRoute("cool")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") setActiveRoute("cool");
                    }}
                  >
                    <div className="m-1">
                      <RouteCard
                        title="Coolest route"
                        badge="Coolest"
                        tone="cool"
                        scored={ranked.coolJourney}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="card-sticker m-1 flex items-center p-4 text-sm font-bold">
                    No cooler option found within +{ranked.walkBudgetMinutes} min —
                    this is already your best route.
                  </div>
                )}
              </>
            ) : (
              <div className="card-sticker m-1 p-4 text-sm font-bold">
                Enter a route to see options.
              </div>
            )}
          </section>

          <ComparisonStrip
            ourCool={ranked ? ranked.coolJourney : null}
            google={googleScored}
            loading={googleLoading}
            error={googleError}
          />

          <RouteMap journey={mapJourney} />
        </div>
      </main>

      <Footer />

      {(usingFixtures || error) && (
        <div className="pointer-events-none fixed bottom-12 left-1/2 z-10 -translate-x-1/2">
          <span className="pill rotate-1 bg-[var(--accent-warm)] px-3 py-1 text-[10px] font-bold uppercase text-black">
            {error ? `Live data unavailable (${error}) — showing demo route` : "Demo route (no API keys set)"}
          </span>
        </div>
      )}
    </div>
  );
}
