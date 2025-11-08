// ...existing code...
"use client";
import React, { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

type LatLng = { lat: number; lng: number; name?: string };
type Report = { id: string; lat: number; lng: number; title?: string; locationName?: string };

export default function InteractiveMap(props: {
  start: LatLng | null;
  end: LatLng | null;
  routeGeoJson: any | null;
  reportMarkers: Report[];
  heatmap?: boolean;
  center?: { lat: number; lng: number };
  onMarkerDrag?: (which: "start" | "end", lat: number, lng: number) => void;
  onMapMove?: (c: { lat: number; lng: number; zoom?: number }) => void;
}) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const startMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  useEffect(() => {
    if (!mapEl.current) return;
    if (mapRef.current) return; // init once

    // Use a minimal style that uses OpenStreetMap raster tiles so map shows roads/labels
    // Note: tile.openstreetmap.org is intended for light use; for production use a tile provider or self-hosted tiles.
    const style = {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          // use explicit subdomain URLs (MapLibre does not expand "{a-c}")
          tiles: [
            "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
            "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png"
          ],
          tileSize: 256,
          attribution:
            '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        },
      },
      layers: [
        {
          id: "osm-tiles",
          type: "raster",
          source: "osm",
        },
      ],
    };

    const map = new maplibregl.Map({
      container: mapEl.current,
      style,
      center: [props.center?.lng ?? 0, props.center?.lat ?? 0],
      zoom: 6,
      attributionControl: true,
    });

    mapRef.current = map;

    map.on("moveend", () => {
      const c = map.getCenter();
      props.onMapMove?.({ lat: c.lat, lng: c.lng, zoom: map.getZoom() });
    });

    map.on("load", () => {
      // route source & layer
      map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ff4da6", "line-width": 5 },
      });

      // reports source (clustered)
      map.addSource("reports", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 50,
      });

      // cluster circles
      map.addLayer({
        id: "report-clusters",
        type: "circle",
        source: "reports",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#ffb3d9",
          "circle-radius": ["step", ["get", "point_count"], 12, 10, 16, 50, 20],
        },
      });

      // cluster count labels
      map.addLayer({
        id: "report-cluster-count",
        type: "symbol",
        source: "reports",
        filter: ["has", "point_count"],
        layout: {
          "text-field": "{point_count_abbreviated}",
          "text-size": 12,
        },
        paint: { "text-color": "#6b2150" },
      });

      // unclustered points
      map.addLayer({
        id: "report-unclustered",
        type: "circle",
        source: "reports",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#ff4da6",
          "circle-radius": 6,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#fff",
        },
      });

      // heatmap layer (above raster, below other overlays)
      map.addLayer({
        id: "reports-heat",
        type: "heatmap",
        source: "reports",
        maxzoom: 15,
        paint: {
          "heatmap-weight": 1,
          "heatmap-intensity": 1,
          "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(255,230,240,0)", 0.2, "#f97d7dff", 0.6, "#fb0404ff"],
        
        },
        layout: { visibility: props.heatmap ? "visible" : "none" },
      });

      // click handlers for unclustered points -> popup
      map.on("click", "report-unclustered", (e) => {
        const f = e.features && e.features[0];
        if (!f) return;
        const propsF = f.properties || {};
        const coords = (f.geometry as any).coordinates.slice();
        // create popup content
        const title = propsF.title ?? propsF.locationName ?? "Report";
        const loc = propsF.locationName ?? "";
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ offset: 10 })
          .setLngLat(coords)
          .setHTML(`<strong style="color:#6b2150">${title}</strong><div style="font-size:12px;color:#444">${loc}</div>`)
          .addTo(map);
      });

      // change cursor on hover
      map.on("mouseenter", "report-unclustered", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "report-unclustered", () => { map.getCanvas().style.cursor = ""; });

      // cluster click: zoom into cluster
      map.on("click", "report-clusters", (e) => {
        const features = map.queryRenderedFeatures(e.point, { layers: ["report-clusters"] });
        if (!features.length) return;
        const clusterId = features[0].properties?.cluster_id;
        (map.getSource("reports") as any).getClusterExpansionZoom(clusterId, (err: any, zoom: number) => {
          if (err) return;
          map.easeTo({ center: (features[0].geometry as any).coordinates, zoom });
        });
      });
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // update center when prop changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.center) return;
    const cur = map.getCenter();
    if (Math.abs(cur.lat - props.center.lat) < 1e-6 && Math.abs(cur.lng - props.center.lng) < 1e-6) return;
    map.easeTo({ center: [props.center.lng, props.center.lat], duration: 600 });
  }, [props.center]);

  // update route data
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource) return;
    const src = map.getSource("route") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const data = props.routeGeoJson ?? { type: "FeatureCollection", features: [] };
    src.setData(data);
  }, [props.routeGeoJson]);

  // update reports data (reactive) + toggle heatmap
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource) return;
    const src = map.getSource("reports") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const features = (props.reportMarkers || []).map((r) => ({
      type: "Feature",
      properties: { id: r.id, title: r.title ?? "Report", locationName: r.locationName ?? "" },
      geometry: { type: "Point", coordinates: [Number(r.lng), Number(r.lat)] },
    }));
    src.setData({ type: "FeatureCollection", features });
    if (map.getLayer("reports-heat")) {
      map.setLayoutProperty("reports-heat", "visibility", props.heatmap ? "visible" : "none");
    }
  }, [props.reportMarkers, props.heatmap]);

  // update start/end draggable markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const makeDraggableMarker = (pos: { lat: number; lng: number }, onDragEnd: (lat: number, lng: number) => void, color = "#ff4da6") => {
      const el = document.createElement("div");
      el.style.width = "18px";
      el.style.height = "18px";
      el.style.borderRadius = "50%";
      el.style.background = color;
      el.style.border = "2px solid white";
      el.style.boxShadow = "0 1px 4px rgba(0,0,0,0.2)";
      const marker = new maplibregl.Marker({ element: el, draggable: true }).setLngLat([pos.lng, pos.lat]).addTo(map);
      marker.on("dragend", () => {
        const c = marker.getLngLat();
        onDragEnd(c.lat, c.lng);
      });
      return marker;
    };

    // start marker
    if (props.start) {
      if (startMarkerRef.current) {
        startMarkerRef.current.setLngLat([props.start.lng, props.start.lat]);
      } else {
        startMarkerRef.current = makeDraggableMarker({ lat: props.start.lat, lng: props.start.lng }, (lat, lng) => props.onMarkerDrag?.("start", lat, lng), "#ff7fbf");
      }
    } else {
      startMarkerRef.current?.remove();
      startMarkerRef.current = null;
    }

    // end marker
    if (props.end) {
      if (endMarkerRef.current) {
        endMarkerRef.current.setLngLat([props.end.lng, props.end.lat]);
      } else {
        endMarkerRef.current = makeDraggableMarker({ lat: props.end.lat, lng: props.end.lng }, (lat, lng) => props.onMarkerDrag?.("end", lat, lng), "#ff4da6");
      }
    } else {
      endMarkerRef.current?.remove();
      endMarkerRef.current = null;
    }
  }, [props.start, props.end, props.onMarkerDrag]);

  return <div ref={mapEl} className="w-full h-full rounded" style={{ minHeight: 520 }} />;
}
// ...existing code...