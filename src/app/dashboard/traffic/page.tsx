"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { collection, getDocs, orderBy, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { format } from "date-fns";

/*
  Traffic page

  Features implemented:
  - Start / End autocomplete (OpenStreetMap Nominatim)
  - Route fetch via OSRM public routing (geojson line)
  - Pass route + markers + reports to a dynamic InteractiveMap component (ssr: false)
    The InteractiveMap is expected to accept props:
      - start: { lat, lng, name } | null
      - end: { lat, lng, name } | null
      - routeGeoJson: GeoJSON.FeatureCollection | null
      - reportMarkers: Array<{ id, lat, lng, title, locationName }>
      - heatmap: boolean
      - onMarkerDrag: (which: "start"|"end", lat:number, lng:number) => void
      - onMapMove: (center:{lat:number,lng:number,zoom?:number}) => void
    (If your InteractiveMap has a different API, adapt it or let me patch it next)
  - Live updates: when user drags start/end markers (via InteractiveMap) or changes selection, route recomputes
  - Shows list of nearby reports + ability to focus a report on map (callback prop)
*/

const InteractiveMap = dynamic(async () => {
  const mod = await import("@/components/dashboard/InteractiveMap");
  // component might export default or named
  return (mod.default ?? (mod as any).InteractiveMap) as React.ComponentType<any>;
}, { ssr: false, loading: () => <div className="h-64 flex items-center justify-center text-gray-500">Loading map...</div> });

type Place = { name: string; lat: number; lon: number };

export default function TrafficPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.push("/auth");
  }, [user, loading, router]);

  // autocomplete + selection
  const [startQuery, setStartQuery] = useState("");
  const [endQuery, setEndQuery] = useState("");
  const [startSug, setStartSug] = useState<Place[]>([]);
  const [endSug, setEndSug] = useState<Place[]>([]);
  const startAbort = useRef<AbortController | null>(null);
  const endAbort = useRef<AbortController | null>(null);

  const [startPlace, setStartPlace] = useState<Place | null>(null);
  const [endPlace, setEndPlace] = useState<Place | null>(null);

  // route + map state
  const [routeGeoJson, setRouteGeoJson] = useState<any | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({ lat: 20.5937, lng: 78.9629 }); // fallback
  const [heatmap, setHeatmap] = useState(true);
  const [reportMarkers, setReportMarkers] = useState<any[]>([]);
  const suggestionsRoot = useRef<HTMLDivElement | null>(null);

  // Fetch recent reports (to show as markers / heatmap)
  const fetchReports = async () => {
    try {
      const q = collection(db, "reports");
      const snap = await getDocs(q); // keep simple / non-indexed
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setReportMarkers(all.map((r: any) => ({
        id: r.id,
        lat: Number(r.lat),
        lng: Number(r.lng),
        title: r.title,
        locationName: r.locationName ?? null,
      })));
    } catch (err) {
      console.error("fetch reports err", err);
    }
  };

  useEffect(() => { fetchReports(); }, []);

  // Nominatim helper
  const searchNominatim = async (q: string, setter: (p: Place[]) => void, abortRef: React.MutableRefObject<AbortController | null>) => {
    abortRef.current?.abort();
    if (!q || q.length < 3) {
      setter([]);
      return;
    }
    const c = new AbortController();
    abortRef.current = c;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=6`;
      const res = await fetch(url, { signal: c.signal, headers: { "Accept-Language": "en" } });
      if (!res.ok) throw new Error("Lookup failed");
      const data = await res.json();
      setter(data.map((d: any) => ({ name: d.display_name, lat: Number(d.lat), lon: Number(d.lon) })));
    } catch (e) {
      if ((e as any).name !== "AbortError") console.warn("nominatim error", e);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => searchNominatim(startQuery, setStartSug, startAbort), 250);
    return () => { clearTimeout(t); startAbort.current?.abort(); };
  }, [startQuery]);

  useEffect(() => {
    const t = setTimeout(() => searchNominatim(endQuery, setEndSug, endAbort), 250);
    return () => { clearTimeout(t); endAbort.current?.abort(); };
  }, [endQuery]);

  // route fetch via OSRM public server (driving). Accepts startPlace and endPlace.
  const fetchRoute = async (s: Place, e: Place) => {
    setRouteLoading(true);
    setRouteGeoJson(null);
    try {
      // OSRM expects lon,lat ; use overview=full and geojson geometry
      const url = `https://router.project-osrm.org/route/v1/driving/${s.lon},${s.lat};${e.lon},${e.lat}?overview=full&geometries=geojson&annotations=duration,distance`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Routing failed");
      const j = await res.json();
      if (j.code !== "Ok" || !j.routes || j.routes.length === 0) {
        throw new Error("No route found");
      }
      // convert to GeoJSON FeatureCollection for map components
      const route = j.routes[0];
      const geojson = {
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          geometry: route.geometry,
          properties: { distance: route.distance, duration: route.duration },
        }],
      };
      setRouteGeoJson(geojson);
      // center map roughly at midpoint
      const midIdx = Math.floor(route.geometry.coordinates.length / 2);
      const [midLon, midLat] = route.geometry.coordinates[midIdx];
      setMapCenter({ lat: midLat, lng: midLon });
    } catch (err) {
      console.error("fetchRoute err", err);
      toast.error?.("Unable to fetch route: " + ((err as Error).message ?? ""));
    } finally {
      setRouteLoading(false);
    }
  };

  // When start/end set, compute route
  useEffect(() => {
    if (startPlace && endPlace) fetchRoute(startPlace, endPlace);
  }, [startPlace, endPlace]);

  // callbacks from InteractiveMap (dragging markers, map movement, clicking report marker)
  const onMarkerDrag = (which: "start" | "end", lat: number, lng: number) => {
    if (which === "start") {
      setStartPlace((p) => ({ name: p?.name ?? "Start (dragged)", lat, lon: lng }));
    } else {
      setEndPlace((p) => ({ name: p?.name ?? "End (dragged)", lat, lon: lng }));
    }
    // recompute route using new coordinates if both exist
    const s = which === "start" ? { name: "start", lat, lon: lng } : startPlace;
    const e = which === "end" ? { name: "end", lat, lon: lng } : endPlace;
    // If both coordinates available now, call OSRM
    const sPlace = which === "start" ? { name: "Start", lat, lon: lng } : startPlace;
    const ePlace = which === "end" ? { name: "End", lat, lon: lng } : endPlace;
    if (sPlace && ePlace) {
      fetchRoute(sPlace, ePlace);
    }
  };

  const onMapMove = (center: { lat: number; lng: number; zoom?: number }) => {
    setMapCenter({ lat: center.lat, lng: center.lng });
  };

  // focus a report marker (InteractiveMap should implement focusing if provided)
  const focusReport = (r: any) => {
    setMapCenter({ lat: r.lat, lng: r.lng });
    // Optionally, instruct InteractiveMap via a prop change (e.g. focusedReportId)
    // For now we just update center state which the map can react to.
  };

  // pick suggestion handlers
  const pickStart = (p: Place) => { setStartPlace(p); setStartQuery(p.name); setStartSug([]); toast.success?.("Start selected"); };
  const pickEnd = (p: Place) => { setEndPlace(p); setEndQuery(p.name); setEndSug([]); toast.success?.("End selected"); };

  if (loading || !user) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <p className="text-lg text-gray-600">Loading Traffic tools...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto p-6 space-y-6">
        <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-rose-700">Traffic — Route & Reports</h1>
            <p className="text-sm text-gray-600 max-w-2xl">Draw routes, see live paths and overlays of community reports (markers / heatmap).</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => { setHeatmap(!heatmap); toast?.success?.(`Heatmap ${heatmap ? "off" : "on"}`); }} className="bg-pink-100 text-pink-700 hover:bg-pink-200">
              {heatmap ? "Heatmap: On" : "Heatmap: Off"}
            </Button>
            <Button size="sm" onClick={() => { fetchReports(); toast.success?.("Reports refreshed"); }} className="bg-rose-50 text-rose-700">Refresh Reports</Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-rose-700">Route Controls</CardTitle>
                <CardDescription>Search start / end, drag markers on the map to update route live.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm">Start</Label>
                    <Input value={startQuery} onChange={(e) => { setStartQuery(e.target.value); setStartPlace(null); }} placeholder="Search start (3+ chars)" />
                    {startSug.length > 0 && (
                      <div className="mt-1 bg-white border rounded shadow max-h-44 overflow-auto z-50">
                        {startSug.map((s, i) => (
                          <button key={i} className="w-full text-left px-3 py-2 hover:bg-rose-50" onClick={() => pickStart(s)}>
                            <div className="text-sm text-rose-700 truncate">{s.name}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    {startPlace && <div className="mt-2 text-xs text-gray-500">Selected: <strong className="text-rose-700">{startPlace.name}</strong></div>}
                  </div>

                  <div>
                    <Label className="text-sm">End</Label>
                    <Input value={endQuery} onChange={(e) => { setEndQuery(e.target.value); setEndPlace(null); }} placeholder="Search end (3+ chars)" />
                    {endSug.length > 0 && (
                      <div className="mt-1 bg-white border rounded shadow max-h-44 overflow-auto z-50">
                        {endSug.map((s, i) => (
                          <button key={i} className="w-full text-left px-3 py-2 hover:bg-rose-50" onClick={() => pickEnd(s)}>
                            <div className="text-sm text-rose-700 truncate">{s.name}</div>
                          </button>
                        ))}
                      </div>
                    )}
                    {endPlace && <div className="mt-2 text-xs text-gray-500">Selected: <strong className="text-rose-700">{endPlace.name}</strong></div>}
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={() => { if (startPlace && endPlace) fetchRoute(startPlace, endPlace); else toast.error?.("Pick start and end"); }} className="bg-pink-500 text-white">Compute Route</Button>
                    <Button variant="ghost" onClick={() => { setStartPlace(null); setEndPlace(null); setRouteGeoJson(null); setStartQuery(""); setEndQuery(""); }} className="text-rose-700">Clear</Button>
                  </div>

                  <div className="pt-2">
                    <h3 className="text-sm font-semibold text-rose-700">Nearby Reports</h3>
                    <div className="text-xs text-gray-500 mb-2">Click a report to focus on the map.</div>
                    <div className="max-h-48 overflow-auto space-y-2">
                      {reportMarkers.length === 0 ? (
                        <div className="text-sm text-gray-500">No reports</div>
                      ) : (
                        reportMarkers.slice(0, 12).map((r) => (
                          <div key={r.id} className="p-2 border rounded hover:bg-rose-50 flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-rose-700 truncate">{r.title ?? "Report"}</div>
                              <div className="text-xs text-gray-500 truncate">{r.locationName ?? `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`}</div>
                            </div>
                            <div>
                              <button className="text-xs text-pink-600" onClick={() => focusReport(r)}>Focus</button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-rose-700">Route Info</CardTitle>
                <CardDescription>Distance / duration (from last computed route)</CardDescription>
              </CardHeader>
              <CardContent>
                {routeGeoJson ? (
                  <>
                    <div className="text-sm text-gray-600">Distance: <strong className="text-rose-700">{(routeGeoJson.features[0].properties.distance/1000).toFixed(2)} km</strong></div>
                    <div className="text-sm text-gray-600">Duration: <strong className="text-rose-700">{Math.round(routeGeoJson.features[0].properties.duration/60)} min</strong></div>
                    <div className="mt-2 text-xs text-gray-500">Route updated from OSRM. For accurate driving distance use a routing engine.</div>
                  </>
                ) : (
                  <div className="text-sm text-gray-500">No route calculated</div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <Card className="h-[640px]">
              <CardHeader>
                <CardTitle className="text-rose-700">Map</CardTitle>
                <CardDescription>Drag start/end markers, click report markers. Live updates while moving.</CardDescription>
              </CardHeader>
              <CardContent className="p-2 h-[560px]">
                <InteractiveMap
                  start={startPlace ? { lat: startPlace.lat, lng: startPlace.lon, name: startPlace.name } : null}
                  end={endPlace ? { lat: endPlace.lat, lng: endPlace.lon, name: endPlace.name } : null}
                  routeGeoJson={routeGeoJson}
                  reportMarkers={reportMarkers}
                  heatmap={heatmap}
                  center={mapCenter}
                  onMarkerDrag={(which: "start"|"end", lat:number, lng:number) => onMarkerDrag(which, lat, lng)}
                  onMapMove={(c: any) => onMapMove(c)}
                  // If InteractiveMap supports focusing a report id, pass focusedReportId prop (optional)
                  // focusedReportId={focusedReportId}
                />
              </CardContent>
            </Card>
          </div>
        </div>

        <footer className="text-xs text-gray-500">
          Tip: OSRM demo server is suitable for testing. For production consider self-hosting OSRM/ORS or using a provider with an API key.
        </footer>
      </div>
    </DashboardLayout>
  );
}