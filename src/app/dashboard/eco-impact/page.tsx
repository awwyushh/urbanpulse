// ...new file...
"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  getDocs,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

/*
  Eco-Impact Estimator page
  - Start / End location autocomplete (Nominatim)
  - Mode select (car / bus / bike)
  - Fuel efficiency and fuel price inputs (for car)
  - Distance (haversine approximation) + estimates: fuel used, CO2, cost
  - Compare saved estimates and export CSV
  - Pink themed UI consistent with app
*/

const PINKS = ["#ffe6f0", "#ffb3d9", "#ff7fbf", "#ff4da6", "#ff1a8c"];

const CO2_PER_LITER = 2.31; // kg CO2 per liter gasoline (approx)

function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const aHarv = sinDLat * sinDLat + sinDLon * sinDLon * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(aHarv), Math.sqrt(1 - aHarv));
  return R * c;
}

export default function EcoImpactPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      // protect page: redirect to auth if not logged in
      router.push("/auth");
    }
  }, [user, loading, router]);

  // autocomplete state (for both start/end)
  const [startQuery, setStartQuery] = useState("");
  const [endQuery, setEndQuery] = useState("");
  const [startSuggestions, setStartSuggestions] = useState<any[]>([]);
  const [endSuggestions, setEndSuggestions] = useState<any[]>([]);
  const startAbort = useRef<AbortController | null>(null);
  const endAbort = useRef<AbortController | null>(null);
  const suggestionsRoot = useRef<HTMLDivElement | null>(null);

  const [startPlace, setStartPlace] = useState<{ name: string; lat: number; lon: number } | null>(null);
  const [endPlace, setEndPlace] = useState<{ name: string; lat: number; lon: number } | null>(null);

  // estimator inputs
  const [mode, setMode] = useState<"car" | "bus" | "bike">("car");
  const [fuelLPer100Km, setFuelLPer100Km] = useState<number>(8); // default car
  const [fuelPricePerL, setFuelPricePerL] = useState<number>(1.2); // currency per liter
  const [numVehicles, setNumVehicles] = useState<number>(1);

  // results
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [fuelUsedL, setFuelUsedL] = useState<number | null>(null);
  const [co2Kg, setCo2Kg] = useState<number | null>(null);
  const [cost, setCost] = useState<number | null>(null);

  // saved estimates
  const [saved, setSaved] = useState<any[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);

  // autocomplete fetch helper
  const searchNominatim = async (q: string, setResults: (r: any[]) => void, abortRef: React.MutableRefObject<AbortController | null>) => {
    abortRef.current?.abort();
    if (!q || q.length < 3) {
      setResults([]);
      return;
    }
    const c = new AbortController();
    abortRef.current = c;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=6`;
      const res = await fetch(url, { signal: c.signal, headers: { "Accept-Language": "en" } });
      if (!res.ok) throw new Error("Lookup failed");
      const data = await res.json();
      setResults(data);
    } catch (e) {
      if ((e as any).name !== "AbortError") {
        console.warn("nominatim error", e);
      }
    }
  };

  useEffect(() => {
    const t = setTimeout(() => searchNominatim(startQuery, setStartSuggestions, startAbort), 250);
    return () => {
      clearTimeout(t);
      startAbort.current?.abort();
    };
  }, [startQuery]);

  useEffect(() => {
    const t = setTimeout(() => searchNominatim(endQuery, setEndSuggestions, endAbort), 250);
    return () => {
      clearTimeout(t);
      endAbort.current?.abort();
    };
  }, [endQuery]);

  // clicking outside will clear suggestion boxes
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!suggestionsRoot.current) return;
      if (!suggestionsRoot.current.contains(e.target as Node)) {
        setStartSuggestions([]);
        setEndSuggestions([]);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pickStart = (s: any) => {
    setStartPlace({ name: s.display_name, lat: Number(s.lat), lon: Number(s.lon) });
    setStartQuery(s.display_name);
    setStartSuggestions([]);
    toast.success?.("Start selected");
  };
  const pickEnd = (s: any) => {
    setEndPlace({ name: s.display_name, lat: Number(s.lat), lon: Number(s.lon) });
    setEndQuery(s.display_name);
    setEndSuggestions([]);
    toast.success?.("End selected");
  };

  const clearPlaces = () => {
    setStartPlace(null);
    setEndPlace(null);
    setStartQuery("");
    setEndQuery("");
    setDistanceKm(null);
    setFuelUsedL(null);
    setCo2Kg(null);
    setCost(null);
  };

  const estimate = () => {
    // compute distance (haversine approx)
    if (!startPlace || !endPlace) {
      toast.error?.("Select both start and end locations (autocomplete) or type coordinates.");
      return;
    }
    const km = haversineKm({ lat: startPlace.lat, lon: startPlace.lon }, { lat: endPlace.lat, lon: endPlace.lon });
    setDistanceKm(+km.toFixed(2));

    if (mode === "car") {
      const fuel = (km * fuelLPer100Km) / 100;
      const totalFuel = fuel * numVehicles;
      const co2 = totalFuel * CO2_PER_LITER;
      const c = totalFuel * fuelPricePerL;
      setFuelUsedL(+totalFuel.toFixed(2));
      setCo2Kg(+co2.toFixed(2));
      setCost(+c.toFixed(2));
    } else if (mode === "bus") {
      // approximate per-vehicle emissions lower per passenger, assume bus emissions per km (kg/km)
      const kgPerKmBus = 0.8; // rough
      const co2 = km * kgPerKmBus;
      setFuelUsedL(null);
      setCo2Kg(+co2.toFixed(2));
      setCost(null);
    } else {
      // bike zero fuel
      setFuelUsedL(0);
      setCo2Kg(0);
      setCost(0);
    }
  };

  const saveEstimate = async () => {
    if (!user) {
      toast.error?.("Sign in to save estimates");
      return;
    }
    if (distanceKm == null || co2Kg == null) {
      toast.error?.("Please run an estimate first");
      return;
    }
    try {
      await addDoc(collection(db, "ecoEstimates"), {
        start: startPlace,
        end: endPlace,
        mode,
        fuelLPer100Km,
        fuelPricePerL,
        numVehicles,
        distanceKm,
        fuelUsedL,
        co2Kg,
        cost,
        createdAt: serverTimestamp(),
        userId: user.uid,
      });
      toast.success?.("Estimate saved");
      fetchSaved();
    } catch (e) {
      console.error(e);
      toast.error?.("Failed to save");
    }
  };

  const fetchSaved = async () => {
    if (!user) return;
    setLoadingSaved(true);
    try {
      const q = query(collection(db, "ecoEstimates"), orderBy("createdAt", "desc"), limit(20));
      const snap = await getDocs(q);
      setSaved(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSaved(false);
    }
  };

  useEffect(() => {
    if (user) fetchSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const exportCsv = () => {
    const rows = [
      ["createdAt", "start", "end", "mode", "distanceKm", "fuelUsedL", "co2Kg", "cost"],
      ...(saved || []).map((s) => [
        s.createdAt?.toDate ? format(s.createdAt.toDate(), "yyyy-MM-dd HH:mm:ss") : "",
        (() => { const p = s.start; return p?.name ?? (p && p.lat != null && p.lon != null ? `${p.lat},${p.lon}` : ""); })(),
        (() => { const p = s.end; return p?.name ?? (p && p.lat != null && p.lon != null ? `${p.lat},${p.lon}` : ""); })(),
        s.mode ?? "",
        s.distanceKm ?? "",
        s.fuelUsedL ?? "",
        s.co2Kg ?? "",
        s.cost ?? "",
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `eco-estimates-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // chart data building for recent saved
  const chartData = (saved || []).slice(0, 6).reverse().map((s: any, i: number) => ({
    name: s.start?.name ? s.start.name.split(",")[0] : `Est ${i+1}`,
    co2: Number(s.co2Kg ?? 0),
    fuel: Number(s.fuelUsedL ?? 0),
  }));

  return (
    <DashboardLayout>
      <div className="max-w-6xl mx-auto p-6 space-y-6">
        <h1 className="text-4xl font-extrabold text-rose-700">Eco‑Impact Estimator</h1>
        <p className="text-sm text-gray-600 max-w-2xl">
          Estimate CO₂ emissions, fuel use and cost for routes. Use the search boxes to pick start and end locations (OpenStreetMap).
          Results are approximate (haversine) — use external routing for accurate road distance. Save and export estimates.
        </p>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg text-rose-700">Create Estimate</CardTitle>
            <CardDescription>Pick start / end, mode and inputs, then run estimate.</CardDescription>
          </CardHeader>
          <CardContent>
            <div ref={suggestionsRoot} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <Label className="text-sm">Start</Label>
                <Input
                  value={startQuery}
                  onChange={(e) => { setStartQuery(e.target.value); setStartPlace(null); }}
                  placeholder="Search start location (3+ chars)"
                />
                {startSuggestions.length > 0 && (
                  <div className="mt-1 bg-white border rounded shadow max-h-56 overflow-auto z-40">
                    {startSuggestions.map((s, i) => (
                      <button key={i} className="w-full text-left px-3 py-2 hover:bg-rose-50" onClick={() => pickStart(s)}>
                        <div className="text-sm text-rose-700 truncate">{s.display_name}</div>
                      </button>
                    ))}
                  </div>
                )}
                {startPlace && <div className="mt-2 text-xs text-gray-500">Selected: <strong className="text-rose-700">{startPlace.name}</strong></div>}
              </div>

              <div>
                <Label className="text-sm">End</Label>
                <Input
                  value={endQuery}
                  onChange={(e) => { setEndQuery(e.target.value); setEndPlace(null); }}
                  placeholder="Search end location (3+ chars)"
                />
                {endSuggestions.length > 0 && (
                  <div className="mt-1 bg-white border rounded shadow max-h-56 overflow-auto z-40">
                    {endSuggestions.map((s, i) => (
                      <button key={i} className="w-full text-left px-3 py-2 hover:bg-rose-50" onClick={() => pickEnd(s)}>
                        <div className="text-sm text-rose-700 truncate">{s.display_name}</div>
                      </button>
                    ))}
                  </div>
                )}
                {endPlace && <div className="mt-2 text-xs text-gray-500">Selected: <strong className="text-rose-700">{endPlace.name}</strong></div>}
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Mode</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as "car"|"bus"|"bike")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="car">Car</SelectItem>
                    <SelectItem value="bus">Bus</SelectItem>
                    <SelectItem value="bike">Bike</SelectItem>
                  </SelectContent>
                </Select>

                {mode === "car" && (
                  <>
                    <div className="mt-2 flex gap-2">
                      <div className="flex-1">
                        <Label className="text-sm">Fuel (L / 100 km)</Label>
                        <Input type="number" value={fuelLPer100Km} onChange={(e) => setFuelLPer100Km(Number(e.target.value))} />
                      </div>
                      <div className="flex-1">
                        <Label className="text-sm">Fuel price / L</Label>
                        <Input type="number" value={fuelPricePerL} onChange={(e) => setFuelPricePerL(Number(e.target.value))} />
                      </div>
                    </div>
                    <div className="mt-2">
                      <Label className="text-sm">Number of vehicles (for group estimate)</Label>
                      <Input type="number" value={numVehicles} onChange={(e) => setNumVehicles(Number(e.target.value))} />
                    </div>
                  </>
                )}
                <div className="flex items-center gap-2 mt-3">
                  <Button onClick={estimate} className="bg-pink-500 hover:bg-pink-600 text-white">Run Estimate</Button>
                  <Button onClick={clearPlaces} variant="ghost">Clear</Button>
                  <div className="ml-auto flex gap-2">
                    <Button onClick={saveEstimate} className="bg-pink-100 text-pink-700 hover:bg-pink-200">Save</Button>
                    <Button onClick={exportCsv} className="bg-rose-50 text-rose-700 hover:bg-rose-100">Export</Button>
                  </div>
                </div>
              </div>
            </div>

            {/* results */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-rose-50 p-4 rounded">
                <div className="text-xs text-gray-500">Distance</div>
                <div className="text-2xl font-bold text-rose-700">{distanceKm != null ? `${distanceKm} km` : "—"}</div>
              </div>
              <div className="bg-rose-50 p-4 rounded">
                <div className="text-xs text-gray-500">Fuel used</div>
                <div className="text-2xl font-bold text-rose-700">{fuelUsedL != null ? `${fuelUsedL} L` : "—"}</div>
              </div>
              <div className="bg-rose-50 p-4 rounded">
                <div className="text-xs text-gray-500">CO₂</div>
                <div className="text-2xl font-bold text-rose-700">{co2Kg != null ? `${co2Kg} kg` : "—"}</div>
              </div>
              <div className="bg-rose-50 p-4 rounded">
                <div className="text-xs text-gray-500">Cost</div>
                <div className="text-2xl font-bold text-rose-700">{cost != null ? `${cost} ` : "—"}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Charts + saved estimates */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-rose-700">Recent Estimates (chart)</CardTitle>
              <CardDescription>CO₂ and fuel from recent saved estimates</CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <div className="text-sm text-gray-500">No saved estimates yet.</div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#fce8f3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="co2" fill={PINKS[3]} />
                      <Bar dataKey="fuel" fill={PINKS[2]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-rose-700">CO₂ Share</CardTitle>
              <CardDescription>Distribution of CO₂ in recent estimates</CardDescription>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <div className="text-sm text-gray-500">No data to show</div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={chartData} dataKey="co2" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                        {chartData.map((_, i) => (
                          <Cell key={i} fill={PINKS[(i % PINKS.length)]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Saved estimates list */}
        <Card>
          <CardHeader>
            <CardTitle className="text-rose-700">Saved Estimates</CardTitle>
            <CardDescription>Recent saved eco estimates (click to load into form)</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingSaved ? (
              <div className="text-sm text-gray-500">Loading...</div>
            ) : saved.length === 0 ? (
              <div className="text-sm text-gray-500">No saved estimates.</div>
            ) : (
              <div className="space-y-3">
                {saved.map((s: any) => (
                  <div key={s.id} className="p-3 border rounded hover:bg-rose-50 cursor-pointer" onClick={() => {
                    setStartPlace(s.start ?? null);
                    setEndPlace(s.end ?? null);
                    setStartQuery(s.start?.name ?? "");
                    setEndQuery(s.end?.name ?? "");
                    setMode(s.mode);
                    setFuelLPer100Km(s.fuelLPer100Km ?? fuelLPer100Km);
                    setFuelPricePerL(s.fuelPricePerL ?? fuelPricePerL);
                    setNumVehicles(s.numVehicles ?? numVehicles);
                    setDistanceKm(Number(s.distanceKm ?? 0));
                    setFuelUsedL(Number(s.fuelUsedL ?? 0));
                    setCo2Kg(Number(s.co2Kg ?? 0));
                    setCost(Number(s.cost ?? 0));
                    toast.success?.("Loaded estimate into form");
                  }}>
                    <div className="flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-semibold text-rose-700 truncate">{s.start?.name ?? "Start"} → {s.end?.name ?? "End"}</div>
                        <div className="text-xs text-gray-500 truncate">{s.distanceKm ?? "—"} km • {s.co2Kg ?? "—"} kg CO₂</div>
                      </div>
                      <div className="text-sm text-gray-600">{s.createdAt?.toDate ? format(s.createdAt.toDate(), "yyyy-MM-dd") : ""}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
// ...end file...