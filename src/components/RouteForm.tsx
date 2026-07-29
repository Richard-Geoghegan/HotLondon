import type { TflDisambiguation } from "../lib/types";
import { PixelSprite } from "./PixelSprite";

export interface DisambiguationState {
  from?: TflDisambiguation;
  to?: TflDisambiguation;
}

interface RouteFormProps {
  from: string;
  to: string;
  walkBudget: number;
  loading: boolean;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  onWalkBudgetChange: (v: number) => void;
  onSubmit: () => void;
  disambiguation: DisambiguationState | null;
  // parameterValue is the ID sent to TfL; label is the human name shown in the box.
  onPickDisambiguation: (which: "from" | "to", parameterValue: string, label: string) => void;
}

function DisambiguationPicker({
  label,
  which,
  data,
  onPick,
}: {
  label: string;
  which: "from" | "to";
  data: TflDisambiguation;
  onPick: (which: "from" | "to", value: string, label: string) => void;
}) {
  const options = data.disambiguationOptions ?? [];
  if (options.length === 0) return null;
  return (
    <label className="block text-[11px] font-bold uppercase tracking-wide">
      Did you mean ({label})?
      <select
        className="pill mt-1 w-full bg-white px-2 py-2 text-sm font-normal normal-case text-black"
        defaultValue=""
        onChange={(e) => {
          const value = e.target.value;
          if (!value) return;
          const chosen = options.find((o) => o.parameterValue === value);
          const name = chosen?.place?.commonName ?? value;
          onPick(which, value, name);
        }}
      >
        <option value="" disabled>
          Choose a {label} match…
        </option>
        {options.map((opt, i) => (
          <option key={i} value={opt.parameterValue ?? ""}>
            {opt.place?.commonName ?? opt.parameterValue ?? "Unknown"}
          </option>
        ))}
      </select>
    </label>
  );
}

// Left column (§3.5) — the sticky-note form card.
export function RouteForm({
  from,
  to,
  walkBudget,
  loading,
  onFromChange,
  onToChange,
  onWalkBudgetChange,
  onSubmit,
  disambiguation,
  onPickDisambiguation,
}: RouteFormProps) {
  const hasDisambiguation =
    !!disambiguation && (!!disambiguation.from || !!disambiguation.to);

  return (
    <form
      className="card-sticker m-3 flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h2 className="font-pixel text-[14px] text-[var(--ink)]">Plan a cool route</h2>

      <label className="block text-[11px] font-bold uppercase tracking-wide">
        From
        <input
          className="pill mt-1 w-full bg-white px-3 py-2 text-sm font-normal normal-case text-black"
          type="text"
          value={from}
          placeholder="e.g. Oxford Circus"
          onChange={(e) => onFromChange(e.target.value)}
        />
      </label>

      <label className="block text-[11px] font-bold uppercase tracking-wide">
        To
        <input
          className="pill mt-1 w-full bg-white px-3 py-2 text-sm font-normal normal-case text-black"
          type="text"
          value={to}
          placeholder="e.g. Liverpool Street"
          onChange={(e) => onToChange(e.target.value)}
        />
      </label>

      <div className="text-[11px] font-bold uppercase tracking-wide">
        <div className="flex items-center justify-between">
          <span>Walk more to stay cool</span>
          <span className="font-pixel text-[14px] normal-case">+{walkBudget}m</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <PixelSprite name="walker" size={20} />
          <input
            className="h-2 w-full accent-[var(--primary)]"
            type="range"
            min={5}
            max={30}
            step={1}
            value={walkBudget}
            onChange={(e) => onWalkBudgetChange(Number(e.target.value))}
            aria-label="Extra walking budget in minutes"
          />
        </div>
        <p className="mt-1 text-[10px] font-normal normal-case text-[var(--ink)]/70">
          A cool route is offered if it's no more than +{walkBudget} min slower
          than the fastest.
        </p>
      </div>

      {hasDisambiguation ? (
        <div className="card-sticker flex flex-col gap-3 bg-[var(--bg)] p-3 shadow-none">
          <p className="text-[11px] font-bold uppercase tracking-wide">
            That was ambiguous — pick the exact stops:
          </p>
          {disambiguation?.from ? (
            <DisambiguationPicker
              label="from"
              which="from"
              data={disambiguation.from}
              onPick={onPickDisambiguation}
            />
          ) : null}
          {disambiguation?.to ? (
            <DisambiguationPicker
              label="to"
              which="to"
              data={disambiguation.to}
              onPick={onPickDisambiguation}
            />
          ) : null}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={loading || !from || !to}
        className="btn-sticker mt-1 flex items-center justify-center gap-2 bg-[var(--primary)] px-4 py-3 font-pixel text-[14px] text-white"
      >
        {loading ? "Finding…" : "Find cool route"}
        <PixelSprite name="ice" size={20} />
      </button>
    </form>
  );
}

export default RouteForm;
