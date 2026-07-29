import { useState } from "react";
import { coolnessScore } from "../lib/heatScore";
import { mapLegToAc } from "../lib/mapLegToAc";
import { AC_CHIP_CLASS } from "../lib/mapColors";
import type { ScoreAs, ScoredJourney, TflLeg } from "../lib/types";
import { PixelSprite } from "./PixelSprite";

interface RouteCardProps {
  title: string;
  badge: string;
  tone: "cool" | "hot";
  scored: ScoredJourney;
}

// Resolve a leg to a chip: AC bucket + human label (walking handled separately).
function legChip(leg: TflLeg): { bucket: ScoreAs | "walking"; label: string } {
  if (leg.mode?.id === "walking") {
    const mins = leg.duration ?? 0;
    return { bucket: "walking", label: `Walk${mins ? ` ${mins}m` : ""}` };
  }
  const ac = mapLegToAc(leg);
  const isBus = leg.mode?.id === "bus";
  return {
    bucket: isBus ? "none" : ac.scoreAs,
    label: ac.label,
  };
}

const AC_TEXT: Record<ScoreAs | "walking", string> = {
  full: "Air-conditioned",
  partial: "Partial AC",
  none: "No AC",
  walking: "On foot",
};

const COOLNESS_SEGMENTS = 10;

// Traffic-light coolness color: blue (cool) → amber → red (hot).
function coolnessColor(pct: number): string {
  if (pct >= 66) return "#38bdf8"; // ice blue
  if (pct >= 33) return "#f59e0b"; // amber
  return "#ef4444"; // flame red
}

// Segmented pixel meter visualising how air-conditioned the route is (0–100).
function CoolnessMeter({ pct }: { pct: number }) {
  const filled = Math.round((pct / 100) * COOLNESS_SEGMENTS);
  const color = coolnessColor(pct);
  const cubes = Math.max(1, Math.round(pct / 20)); // 1–5 ice cubes
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/70">
          Coolness
        </span>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-0.5">
            {Array.from({ length: cubes }).map((_, i) => (
              <PixelSprite key={i} name="ice" size={12} />
            ))}
          </span>
          <span className="font-pixel text-[16px]" style={{ color }}>
            {pct}%
          </span>
        </div>
      </div>
      <div
        className="mt-1 flex gap-[3px]"
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Route coolness"
      >
        {Array.from({ length: COOLNESS_SEGMENTS }).map((_, i) => (
          <span
            key={i}
            className="h-4 flex-1 border-2 border-black"
            style={{ background: i < filled ? color : "transparent" }}
          />
        ))}
      </div>
    </div>
  );
}

export function RouteCard({ title, badge, tone, scored }: RouteCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { journey, score } = scored;
  const coolness = coolnessScore(score);
  const sprite = tone === "cool" ? "ice" : "flame";
  const badgeRotation = tone === "cool" ? "-rotate-2" : "rotate-2";

  return (
    <div className="card-sticker flex min-h-0 flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span
            className={`pill inline-block ${badgeRotation} bg-[var(--primary)] px-2 py-1 text-[10px] font-bold uppercase text-white`}
          >
            {badge}
          </span>
          <h3 className="mt-2 font-pixel text-[14px] leading-snug text-[var(--ink)]">
            {title}
          </h3>
        </div>
        <PixelSprite name={sprite} intensity={tone === "hot" ? 1 : 0} size={30} />
      </div>

      <div className="mt-3 flex items-end gap-4">
        <div>
          <div className="font-pixel text-[22px] text-[var(--ink)]">
            {Math.round(score.totalMinutes)}
            <span className="text-[12px]"> min</span>
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/70">
            Total time
          </div>
        </div>
        <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]/50">
          Heat score {score.heatScore.toFixed(1)}
        </div>
      </div>

      <CoolnessMeter pct={coolness} />

      {/* Leg chips ------------------------------------------------------- */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {journey.legs.map((leg, i) => {
          const chip = legChip(leg);
          return (
            <span
              key={i}
              className={`pill px-2 py-1 text-[10px] font-bold ${AC_CHIP_CLASS[chip.bucket]}`}
              title={AC_TEXT[chip.bucket]}
            >
              {chip.label}
            </span>
          );
        })}
      </div>

      {/* Expandable step-by-step list — the ONLY page-scrolling element. */}
      <button
        type="button"
        className="mt-3 self-start text-[11px] font-bold uppercase tracking-wide underline"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? "Hide steps" : "Show steps"}
      </button>

      {expanded ? (
        <ol className="step-scroll mt-2 flex flex-col gap-2 border-t-2 border-black/20 pt-2">
          {journey.legs.map((leg, i) => {
            const chip = legChip(leg);
            const mins = Math.round(
              leg.arrivalTime && leg.departureTime
                ? (Date.parse(leg.arrivalTime) - Date.parse(leg.departureTime)) / 60000
                : leg.duration ?? 0,
            );
            return (
              <li key={i} className="flex items-start gap-2 text-[12px]">
                <span
                  className={`pill mt-0.5 h-3 w-3 shrink-0 ${AC_CHIP_CLASS[chip.bucket]}`}
                  aria-hidden
                />
                <span className="flex-1">
                  {leg.instruction?.summary ?? chip.label}
                  <span className="text-[var(--ink)]/60"> · {mins} min · {AC_TEXT[chip.bucket]}</span>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

export default RouteCard;
