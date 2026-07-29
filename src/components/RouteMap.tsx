import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import { mapLegToAc } from "../lib/mapLegToAc";
import {
  LINE_COLOR_MATCH_EXPRESSION,
  TRANSIT_LINE_WIDTH,
  WALKING_LINE_DASHARRAY,
  WALKING_LINE_WIDTH,
} from "../lib/mapColors";
import type { TflJourney, TflLeg } from "../lib/types";
import { renderSpriteSvg } from "./PixelSprite";

// §3.6 — muted light basemap, no API key, closest to a clean poster backdrop.
const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const SOURCE_ID = "route-legs";
const LINE_LAYER = "route-legs-line";
const WALK_LAYER = "route-legs-walk";

interface RouteMapProps {
  journey: TflJourney | null;
}

// Parse a leg's "[[lat,lon],…]" string into GeoJSON [lon,lat] coordinates.
function parseLineString(raw?: string): [number, number][] {
  if (!raw) return [];
  try {
    const pairs = JSON.parse(raw) as [number, number][];
    return pairs
      .filter((p) => Array.isArray(p) && p.length >= 2)
      .map(([lat, lon]) => [lon, lat] as [number, number]);
  } catch {
    return [];
  }
}

// The map's acStatus tag MUST come from the same resolver as scoring so the two
// can never drift (§3.6). Walking legs are tagged "walking", not scored.
function legAcTag(leg: TflLeg): string {
  if (leg.mode?.id === "walking") return "walking";
  return mapLegToAc(leg).scoreAs;
}

function journeyToGeoJSON(journey: TflJourney): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const leg of journey.legs ?? []) {
    let coords = parseLineString(leg.path?.lineString);
    // Fall back to a straight departure→arrival segment if geometry is missing.
    if (coords.length < 2) {
      const d = leg.departurePoint;
      const a = leg.arrivalPoint;
      if (d?.lon != null && d?.lat != null && a?.lon != null && a?.lat != null) {
        coords = [
          [d.lon, d.lat],
          [a.lon, a.lat],
        ];
      }
    }
    if (coords.length < 2) continue;
    features.push({
      type: "Feature",
      properties: { acStatus: legAcTag(leg) },
      geometry: { type: "LineString", coordinates: coords },
    });
  }
  return { type: "FeatureCollection", features };
}

function boundsOf(fc: GeoJSON.FeatureCollection): maplibregl.LngLatBounds | null {
  const bounds = new maplibregl.LngLatBounds();
  let any = false;
  for (const f of fc.features) {
    if (f.geometry.type !== "LineString") continue;
    for (const c of f.geometry.coordinates as [number, number][]) {
      bounds.extend(c);
      any = true;
    }
  }
  return any ? bounds : null;
}

function spriteMarkerEl(name: "walker" | "pin"): HTMLDivElement {
  const el = document.createElement("div");
  el.innerHTML = renderSpriteSvg(name, 30);
  el.style.filter = "drop-shadow(2px 2px 0 rgba(0,0,0,0.6))";
  return el;
}

export function RouteMap({ journey }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const readyRef = useRef(false);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  // Init once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [-0.1278, 51.5074], // London
      zoom: 10,
      attributionControl: { compact: false }, // keep OpenFreeMap/OSM attribution
    });
    mapRef.current = map;
    map.on("load", () => {
      readyRef.current = true;
      drawJourney();
    });
    return () => {
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw whenever the journey changes (MapLibre sources don't auto-update).
  useEffect(() => {
    if (readyRef.current) drawJourney();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journey]);

  function clearLayers(map: maplibregl.Map) {
    for (const id of [LINE_LAYER, WALK_LAYER]) {
      if (map.getLayer(id)) map.removeLayer(id);
    }
    if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);
    for (const m of markersRef.current) m.remove();
    markersRef.current = [];
  }

  function drawJourney() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;

    clearLayers(map);
    if (!journey) return;

    const fc = journeyToGeoJSON(journey);
    if (fc.features.length === 0) return;

    map.addSource(SOURCE_ID, { type: "geojson", data: fc });

    // Solid transit legs, colored by AC bucket (theme-independent).
    map.addLayer({
      id: LINE_LAYER,
      type: "line",
      source: SOURCE_ID,
      filter: ["!=", ["get", "acStatus"], "walking"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": LINE_COLOR_MATCH_EXPRESSION as unknown as maplibregl.ExpressionSpecification,
        "line-width": TRANSIT_LINE_WIDTH,
      },
    });

    // Dashed grey walking legs.
    map.addLayer({
      id: WALK_LAYER,
      type: "line",
      source: SOURCE_ID,
      filter: ["==", ["get", "acStatus"], "walking"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#333333",
        "line-width": WALKING_LINE_WIDTH,
        "line-dasharray": WALKING_LINE_DASHARRAY,
      },
    });

    // Origin (walker) + destination (pin) markers.
    const legs = journey.legs ?? [];
    const first = legs[0]?.departurePoint;
    const last = legs[legs.length - 1]?.arrivalPoint;
    if (first?.lon != null && first?.lat != null) {
      markersRef.current.push(
        new maplibregl.Marker({ element: spriteMarkerEl("walker"), anchor: "bottom" })
          .setLngLat([first.lon, first.lat])
          .addTo(map),
      );
    }
    if (last?.lon != null && last?.lat != null) {
      markersRef.current.push(
        new maplibregl.Marker({ element: spriteMarkerEl("pin"), anchor: "bottom" })
          .setLngLat([last.lon, last.lat])
          .addTo(map),
      );
    }

    // Always re-fit to the new route.
    const bounds = boundsOf(fc);
    if (bounds) map.fitBounds(bounds, { padding: 40, duration: 300 });
  }

  return (
    <div className="map-container relative m-3 mt-1 min-h-[220px] flex-1 border-[3px] border-black">
      <div ref={containerRef} className="absolute inset-0" />
    </div>
  );
}

export default RouteMap;
