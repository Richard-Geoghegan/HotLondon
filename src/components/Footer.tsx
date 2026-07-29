import { AC_DATASET_LAST_VERIFIED } from "../lib/mapLegToAc";

// Row 3 (§3.5) — data provenance in a single fixed-height strip.
export function Footer() {
  return (
    <footer className="flex h-10 items-center justify-between gap-3 border-t-[3px] border-black bg-[var(--secondary)] px-4 text-[10px] font-bold uppercase tracking-wide text-white/80">
      <span>AC data verified {AC_DATASET_LAST_VERIFIED}</span>
      <span className="truncate">
        Routes: TfL Journey Planner · Heat: UKHSA / Open-Meteo · Map:
        OpenFreeMap &amp; OpenStreetMap · Compare: Google Directions
      </span>
    </footer>
  );
}

export default Footer;
