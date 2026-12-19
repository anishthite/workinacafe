"use client";

import type { ExpressionSpecification, GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useEffectEvent, useRef } from "react";

import { Storefront } from "@/components/storefront";
import { Map, MapControls, MapMarker, MarkerContent, useMap } from "@/components/ui/map";
import type { Cafe } from "@/lib/cafes";
import { openState, type Now } from "@/lib/hours";

export const SF_CENTER: [number, number] = [-122.4376, 37.7655];

export type Bounds = { west: number; south: number; east: number; north: number };

// One basemap for both themes; MapTint recolors it to match.
const STYLE = "https://tiles.openfreemap.org/styles/positron";
export const MAP_STYLES = { light: STYLE, dark: STYLE };

const TINTS = {
  light: {
    land: "#f6ecdb",
    building: "#eee0ca",
    green: "#d8deb9",
    water: "#b4d0cb",
    roadEdge: "#e5d3b9",
    road: "#fffdf8",
    street: "#fffaf0",
    label: "#84695a",
    halo: "#fbf4e9",
  },
  dark: {
    land: "#231814",
    building: "#2c1f19",
    green: "#2b3020",
    water: "#15211f",
    roadEdge: "#33251e",
    road: "#50392d",
    street: "#38281f",
    label: "#bda290",
    halo: "#1d1310",
  },
};

/** Recolors the basemap so the map and the interface read as one surface. */
export function MapTint() {
  const { map, isLoaded, resolvedTheme } = useMap();

  useEffect(() => {
    if (!map || !isLoaded) return;
    const tint = TINTS[resolvedTheme];

    // The basemap leaves out lawns, and with them Golden Gate Park.
    if (!map.getLayer("park-grass")) {
      map.addLayer(
        { id: "park-grass", type: "fill", source: "openmaptiles", "source-layer": "landcover", filter: ["==", ["get", "class"], "grass"] },
        "park",
      );
    }

    for (const { id, type } of map.getStyle().layers) {
      if (id.startsWith("cafes")) continue;
      if (id === "park") map.setFilter(id, NOT_A_DISTRICT);
      if (type === "background") map.setPaintProperty(id, "background-color", tint.land);
      if (type === "fill") {
        const color = /water/.test(id)
          ? tint.water
          : /park|wood|grass/.test(id)
            ? tint.green
            : /building/.test(id)
              ? tint.building
              : tint.land;
        map.setPaintProperty(id, "fill-color", color);
        if (/building/.test(id)) map.setPaintProperty(id, "fill-outline-color", tint.roadEdge);
      }
      if (type === "line" && !/boundary/.test(id)) {
        const color = /waterway/.test(id)
          ? tint.water
          : /casing|subtle/.test(id)
            ? tint.roadEdge
            : /motorway|major/.test(id)
              ? tint.road
              : tint.street;
        map.setPaintProperty(id, "line-color", color);
      }
      if (type === "symbol" && !/shield/.test(id)) {
        map.setPaintProperty(id, "text-color", tint.label);
        map.setPaintProperty(id, "text-halo-color", tint.halo);
      }
    }
  }, [map, isLoaded, resolvedTheme]);

  return null;
}

const PIN = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" fill="#b5432a" stroke="#fffaf2" stroke-width="2.5"/><path d="M11 14h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zm12 1.5h1.5a2.7 2.7 0 0 1 0 5.4H23" fill="#fffaf2" stroke="#fffaf2" stroke-width="1.6" stroke-linejoin="round"/><path d="M11.8 14.8h10.4v4.8H11.8z" fill="#fffaf2"/></svg>`;

// The basemap draws whole cultural districts as parks.
const NOT_A_DISTRICT: ExpressionSpecification = ["!", ["in", "District", ["coalesce", ["get", "name"], ""]]];

const isPick: ExpressionSpecification = ["==", ["get", "kind"], "pick"];

function CafeLayers({
  cafes,
  hiddenId,
  now,
  onSelect,
  onHover,
}: {
  cafes: Cafe[];
  /** The selected café has its own marker. */
  hiddenId?: string;
  now: Now | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const { map, isLoaded, resolvedTheme } = useMap();
  const handleSelect = useEffectEvent(onSelect);
  const handleHover = useEffectEvent(onHover);
  const latest = useRef<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });

  useEffect(() => {
    latest.current = {
      type: "FeatureCollection",
      features: cafes.filter(({ id }) => id !== hiddenId).map((cafe) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [cafe.lng, cafe.lat] },
        properties: {
          id: cafe.id,
          name: cafe.name,
          kind: cafe.work ? "pick" : openState(cafe.week, now)?.open === false ? "closed" : "cafe",
        },
      })),
    };
    map?.getSource<GeoJSONSource>("cafes")?.setData(latest.current);
  }, [map, cafes, hiddenId, now]);

  useEffect(() => {
    if (!map || !isLoaded) return;
    const dark = resolvedTheme === "dark";
    const tint = TINTS[resolvedTheme];
    let live = true;

    map.addSource("cafes", { type: "geojson", data: latest.current });
    map.addLayer({
      id: "cafes-dots",
      type: "circle",
      source: "cafes",
      filter: ["!", isPick],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 13, 4, 15, 7, 17, 10],
        "circle-color": ["match", ["get", "kind"], "closed", dark ? "#7d6455" : "#c9ae97", dark ? "#e3bd97" : "#7c4a33"],
        "circle-stroke-color": tint.halo,
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 14, 1.6],
      },
    });
    map.addLayer({
      id: "cafes-names",
      type: "symbol",
      source: "cafes",
      minzoom: 14.6,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
        "text-offset": [0, 1.2],
        "text-anchor": "top",
        "text-max-width": 8,
        "symbol-sort-key": ["case", isPick, 0, 1],
      },
      paint: { "text-color": dark ? "#f8ecdc" : "#5b3222", "text-halo-color": tint.halo, "text-halo-width": 1.5 },
    });

    const image = new Image(72, 72);
    image.onload = () => {
      if (!live) return;
      if (!map.hasImage("cafe-pick")) map.addImage("cafe-pick", image, { pixelRatio: 2 });
      map.addLayer({
        id: "cafes-picks",
        type: "symbol",
        source: "cafes",
        filter: isPick,
        layout: {
          "icon-image": "cafe-pick",
          "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 13, 0.75, 15, 1],
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
      });
    };
    image.src = `data:image/svg+xml,${encodeURIComponent(PIN)}`;

    // A few pixels of slack makes the small dots easy to hit.
    const at = (event: MapLayerMouseEvent, slack: number) => {
      const { x, y } = event.point;
      const layers = ["cafes-picks", "cafes-dots"].filter((layer) => map.getLayer(layer));
      return map.queryRenderedFeatures([[x - slack, y - slack], [x + slack, y + slack]], { layers })[0]?.properties.id as string | undefined;
    };
    const click = (event: MapLayerMouseEvent) => {
      const id = at(event, 8);
      if (id) handleSelect(id);
    };
    const move = (event: MapLayerMouseEvent) => {
      const id = at(event, 3) ?? null;
      map.getCanvas().style.cursor = id ? "pointer" : "";
      handleHover(id);
    };
    const leave = () => handleHover(null);
    map.on("click", click);
    map.on("mousemove", move);
    map.on("mouseout", leave);

    return () => {
      live = false;
      map.off("click", click);
      map.off("mousemove", move);
      map.off("mouseout", leave);
      if (!map.style) return; // The map itself is already gone.
      for (const layer of ["cafes-picks", "cafes-names", "cafes-dots"]) if (map.getLayer(layer)) map.removeLayer(layer);
      if (map.getSource("cafes")) map.removeSource("cafes");
    };
  }, [map, isLoaded, resolvedTheme]);

  return null;
}

/** The part of the map the results panel covers, in pixels. */
function panelInsets(height: number) {
  if (window.matchMedia("(min-width: 768px)").matches) return { left: 464, bottom: 0 };
  return { left: 0, bottom: height * 0.55 };
}

function Camera({ selected, area, onUserMove }: { selected: Cafe | null; area: Bounds | null; onUserMove: (bounds: Bounds) => void }) {
  const { map, isLoaded } = useMap();
  const framed = useRef(false);
  const handleUserMove = useEffectEvent(onUserMove);

  useEffect(() => {
    if (!map) return;
    const moved = (event: { originalEvent?: unknown }) => {
      if (!event.originalEvent) return;
      const { clientWidth, clientHeight } = map.getContainer();
      const { left, bottom } = panelInsets(clientHeight);
      const southWest = map.unproject([left, clientHeight - bottom]);
      const northEast = map.unproject([clientWidth, 0]);
      handleUserMove({ west: southWest.lng, south: southWest.lat, east: northEast.lng, north: northEast.lat });
    };
    map.on("moveend", moved);
    return () => void map.off("moveend", moved);
  }, [map]);

  const id = selected?.id;
  const lng = selected?.lng;
  const lat = selected?.lat;
  useEffect(() => {
    if (!map || !isLoaded) return;
    const { left, bottom } = panelInsets(map.getContainer().clientHeight);
    const offset: [number, number] = [left / 2, -bottom / 2];
    if (id && lng !== undefined && lat !== undefined) {
      map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 15), offset, duration: framed.current ? 700 : 0 });
    } else if (!framed.current) {
      map.easeTo({ center: SF_CENTER, offset, duration: 0 });
    }
    framed.current = true;
  }, [map, isLoaded, id, lng, lat]);

  useEffect(() => {
    if (!map || !isLoaded || !area) return;
    const { left, bottom } = panelInsets(map.getContainer().clientHeight);
    map.fitBounds([area.west, area.south, area.east, area.north], {
      padding: { left: left + 40, bottom: bottom + 40, top: 70, right: 60 },
      maxZoom: 15.5,
      duration: 700,
    });
  }, [map, isLoaded, area]);

  return null;
}

export function CafeMap({
  cafes,
  now,
  selected,
  hovered,
  area,
  onHover,
  onSelect,
  onLocate,
  onUserMove,
}: {
  cafes: Cafe[];
  now: Now | null;
  selected: Cafe | null;
  hovered: Cafe | null;
  /** Moves the map to frame these bounds when they change. */
  area: Bounds | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onLocate: (point: { lng: number; lat: number }) => void;
  onUserMove: (bounds: Bounds) => void;
}) {
  return (
    <Map center={SF_CENTER} maxZoom={18} minZoom={10.5} styles={MAP_STYLES} zoom={12.6}>
      <MapTint />
      <CafeLayers cafes={cafes} hiddenId={selected?.id} now={now} onHover={onHover} onSelect={onSelect} />
      <Camera area={area} onUserMove={onUserMove} selected={selected} />

      {hovered && hovered.id !== selected?.id && (
        <MapMarker anchor="bottom" key={`hover-${hovered.id}`} latitude={hovered.lat} longitude={hovered.lng} offset={[0, -14]}>
          <MarkerContent className="pointer-events-none">
            <span className="block rounded-lg bg-foreground px-2.5 py-1.5 font-sans text-xs font-semibold whitespace-nowrap text-background shadow-lg">
              {hovered.name}
            </span>
          </MarkerContent>
        </MapMarker>
      )}

      {selected && (
        <MapMarker anchor="bottom" key={`selected-${selected.id}`} latitude={selected.lat} longitude={selected.lng}>
          <MarkerContent className="pointer-events-none">
            <div className="flex origin-bottom animate-in flex-col items-center duration-300 ease-out zoom-in-75 fade-in-0">
              <div className="rounded-2xl border-2 border-primary bg-card p-1.5 pb-0 shadow-xl">
                <Storefront cafe={selected} className="w-24" open={openState(selected.week, now)?.open ?? null} />
              </div>
              <span className="-mt-[7px] size-3 rotate-45 border-r-2 border-b-2 border-primary bg-card" />
            </div>
          </MarkerContent>
        </MapMarker>
      )}

      <MapControls
        className="max-md:top-16 max-md:right-3 max-md:bottom-auto max-md:group-data-[sheet=2]/app:hidden md:right-3 [&_button]:size-9"
        onLocate={({ longitude, latitude }) => onLocate({ lng: longitude, lat: latitude })}
        showLocate
      />
    </Map>
  );
}
