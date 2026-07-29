import { coolnessScore } from "../lib/heatScore";
import type { ScoredJourney } from "../lib/types";
import { PixelSprite } from "./PixelSprite";

interface ComparisonStripProps {
  ourCool: ScoredJourney | null;
  google: ScoredJourney | null;
  loading: boolean;
  error: string | null;
}

// Row B (§3.5) — how our cool pick stacks up against Google Maps' transit pick.
export function ComparisonStrip({ ourCool, google, loading, error }: ComparisonStripProps) {
  return (
    <div className="card-sticker mx-3 mb-2 mt-1 flex items-center gap-4 p-3">
      <span className="pill -rotate-2 shrink-0 bg-[var(--secondary)] px-2 py-1 text-[10px] font-bold uppercase text-white">
        vs Google Maps
      </span>

      {loading ? (
        <span className="text-xs font-bold">Comparing with Google…</span>
      ) : error ? (
        <span className="text-xs font-bold text-[var(--ink)]/70">
          Google comparison unavailable ({error}).
        </span>
      ) : !google || !ourCool ? (
        <span className="text-xs font-bold text-[var(--ink)]/60">
          Run a route to compare.
        </span>
      ) : (
        <div className="flex flex-1 items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <PixelSprite name="flame" size={20} />
            <div className="leading-tight">
              <div className="font-pixel text-[14px]">
                {Math.round(google.score.totalMinutes)} min
              </div>
              <div className="text-[10px] font-bold uppercase text-[var(--ink)]/70">
                Google · {coolnessScore(google.score)}% cool
              </div>
            </div>
          </div>

          <span className="font-pixel text-[14px]">→</span>

          <div className="flex items-center gap-2">
            <PixelSprite name="ice" size={20} />
            <div className="leading-tight">
              <div className="font-pixel text-[14px]">
                {Math.round(ourCool.score.totalMinutes)} min
              </div>
              <div className="text-[10px] font-bold uppercase text-[var(--ink)]/70">
                Cool route · {coolnessScore(ourCool.score)}% cool
              </div>
            </div>
          </div>

          <div className="pill rotate-1 bg-[var(--accent-warm)] px-2 py-1 text-[10px] font-bold uppercase text-black">
            {formatDelta(coolnessScore(ourCool.score) - coolnessScore(google.score))}
          </div>
        </div>
      )}
    </div>
  );
}

function formatDelta(coolnessGained: number): string {
  if (coolnessGained <= 1) return "similar coolness";
  return `+${Math.round(coolnessGained)}% cooler`;
}

export default ComparisonStrip;
