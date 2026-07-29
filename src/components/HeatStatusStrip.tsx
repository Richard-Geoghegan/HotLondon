import type { HeatStatusResponse, Severity } from "../lib/types";
import { SEVERITY_LABEL, SEVERITY_SPRITE } from "../lib/theme";
import { PixelSprite } from "./PixelSprite";

interface HeatStatusStripProps {
  severity: Severity;
  status: HeatStatusResponse | null;
  loading: boolean;
}

// Row 1 chrome (§3.5): current London heat severity, live temp, data source.
export function HeatStatusStrip({ severity, status, loading }: HeatStatusStripProps) {
  const sprite = SEVERITY_SPRITE[severity];
  const intensity = severity === "red" ? 2 : severity === "amber" ? 1 : 0;

  return (
    <header className="flex h-16 items-center justify-between gap-3 border-b-[3px] border-black bg-[var(--secondary)] px-4">
      <div className="flex items-center gap-3">
        <PixelSprite name={sprite} intensity={intensity} size={28} />
        <div className="leading-tight">
          <h1 className="font-pixel text-[14px] text-white">Cool Route London</h1>
          <p className="text-[11px] font-bold uppercase tracking-wide text-white/80">
            Ride the air-conditioned way
          </p>
        </div>
      </div>

      <div
        className="pill -rotate-2 bg-[var(--card-bg)] px-3 py-1 text-[var(--ink)]"
        title={status ? `Source: ${status.source}` : undefined}
      >
        {loading ? (
          <span className="text-xs font-bold">Checking London heat…</span>
        ) : (
          <div className="flex items-center gap-2">
            <PixelSprite name={sprite} intensity={intensity === 2 ? 2 : 0} size={18} />
            <span className="text-xs font-bold uppercase">{SEVERITY_LABEL[severity]}</span>
            {status ? (
              <span className="font-pixel text-[14px]">{Math.round(status.tempC)}°C</span>
            ) : null}
          </div>
        )}
      </div>
    </header>
  );
}

export default HeatStatusStrip;
