// ...existing code...
"use client";

import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format, subDays } from "date-fns";
import { toast } from "sonner";
import {
  collection,
  query,
  where,
  getDocs,
  Timestamp,
  addDoc,
  serverTimestamp,
  orderBy,
  limit,
} from "firebase/firestore";
import { db } from "@/lib/firebase"; // Import Firestore instance
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

// Define a type for your report data
interface ReportData {
  id: string;
  location: { name: string; lat: number; lon: number };
  date: string;
  traffic: { avgCongestionIndex: number; peakCongestionTime: string; totalIncidents: number };
  airQuality: { avgAQI: number; dominantPollutant: string; unhealthyHours: number };
  co2Emissions: { estimatedTons: number; fuelWasteGallons: number };
  noiseLevels: { avgdB: number; peakdB: number };
}

export default function ReportsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [dateRange, setDateRange] = useState<{ from: Date | undefined; to: Date | undefined }>({
    from: subDays(new Date(), 7),
    to: new Date(),
  });
  const [selectedLocation, setSelectedLocation] = useState("New York City");
  const [generatedReport, setGeneratedReport] = useState<ReportData[] | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // reports + location state
  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [myLocationSource, setMyLocationSource] = useState<"gps" | "ip" | "manual" | null>(null);
  const [nearbyReports, setNearbyReports] = useState<any[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportDesc, setReportDesc] = useState("");
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(5);

  const [locationError, setLocationError] = useState<string | null>(null);
  const [manualLat, setManualLat] = useState<string>("");
  const [manualLng, setManualLng] = useState<string>("");

  // Autocomplete states (Nominatim)
  const [locQuery, setLocQuery] = useState("");
  const [locSuggestions, setLocSuggestions] = useState<
    { display_name: string; lat: string; lon: string; type?: string }[]
  >([]);
  const [locLoading, setLocLoading] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<{ name: string; lat: number; lon: number } | null>(null);
  const locAbortRef = useRef<AbortController | null>(null);
  const suggestionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/auth");
    }
  }, [user, loading, router]);

  // Improved getCurrentPosition: rely on browser API timeout (no custom timer),
  // check Permissions API when available to avoid premature aborts.
  const getCurrentPosition = (opts?: PositionOptions): Promise<GeolocationPosition> =>
    new Promise(async (resolve, reject) => {
      if (!("geolocation" in navigator)) {
        reject(new Error("Geolocation not supported by browser"));
        return;
      }

      try {
        // If Permissions API exists, inspect state to give clearer feedback
        // (some browsers delay the prompt causing earlier logic to treat it as failure)
        // This does not request permission, only queries existing state.
        if ("permissions" in navigator) {
          try {
            // @ts-ignore - TS types may not include 'geolocation' string in all lib versions
            const perm = await (navigator as any).permissions.query({ name: "geolocation" });
            // if denied, fail fast
            if (perm.state === "denied") {
              reject(new Error("Permission denied"));
              return;
            }
            // otherwise continue to request current position and let browser prompt
          } catch {
            // ignore permissions query errors and continue
          }
        }

        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve(pos);
          },
          (err) => {
            const msg =
              err && (err as any).code
                ? (err as any).code === 1
                  ? "Permission denied"
                  : (err as any).code === 2
                    ? "Position unavailable"
                    : (err as any).code === 3
                      ? "Timeout obtaining position"
                      : "Unknown geolocation error"
                : err?.message ?? "Unknown error";
            const ex = new Error(msg);
            (ex as any).original = err;
            reject(ex);
          },
          {
            // allow longer timeout to accommodate slow devices / prompts
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: opts?.timeout ?? 20000,
          }
        );
      } catch (err) {
        reject(err);
      }
    });

  // IP-based fallback (use when geolocation fails or user denied)
  const useIpFallback = async () => {
    try {
      setLocationError("Resolving via IP...");
      const res = await fetch("https://ipapi.co/json/");
      if (!res.ok) throw new Error("IP lookup failed");
      const j = await res.json();
      const lat = j.latitude ?? j.lat;
      const lon = j.longitude ?? j.lon;
      if (lat && lon) {
        setMyLocation({ lat: Number(lat), lng: Number(lon) });
        setMyLocationSource("ip");
        setLocationError(null);
        toast.success?.("Location set from IP (approx.)");
      } else {
        throw new Error("No coords in IP response");
      }
    } catch (err) {
      console.warn("IP fallback error", err);
      const msg = (err as Error).message ?? "IP fallback failed";
      setLocationError(msg);
      toast.error?.("IP fallback failed: " + msg);
    }
  };

  // allow manual coords to be applied
  const applyManualCoords = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!isFinite(lat) || !isFinite(lng)) {
      toast.error?.("Enter valid numeric coordinates");
      return;
    }
    setMyLocation({ lat, lng });
    setMyLocationSource("manual");
    setLocationError(null);
    toast.success?.("Manual location applied");
  };

  // On mount try browser geolocation once (no premature timeout)
  useEffect(() => {
    (async () => {
      try {
        const pos = await getCurrentPosition({ timeout: 20000 });
        setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setMyLocationSource("gps");
        setLocationError(null);
      } catch (err) {
        console.warn("loc error", err);
        const message = (err as Error).message || "Unknown error acquiring position";
        setLocationError(message);
        // do not auto-fallback; surface button to user, but also attempt a silent IP fallback
        // to improve UX (only if permission explicitly denied or position unavailable)
        if ((err as Error).message === "Permission denied" || (err as Error).message === "Position unavailable") {
          // try ip fallback silently
          try {
            const res = await fetch("https://ipapi.co/json/");
            if (res.ok) {
              const j = await res.json();
              const lat = j.latitude ?? j.lat;
              const lon = j.longitude ?? j.lon;
              if (lat && lon) {
                setMyLocation({ lat: Number(lat), lng: Number(lon) });
                setMyLocationSource("ip");
                setLocationError("Using approximate location from IP");
                toast.success?.("Using approximate location from IP");
                return;
              }
            }
          } catch (e) {
            // ignore
          }
        }
      }
    })();
  }, []);

  // haversine distance (km)
  const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const sinDLat = Math.sin(dLat / 2);
    const sinDLon = Math.sin(dLon / 2);
    const aHarv = sinDLat * sinDLat + sinDLon * sinDLon * Math.cos(lat1) * Math.cos(lat2);
    const c = 2 * Math.atan2(Math.sqrt(aHarv), Math.sqrt(1 - aHarv));
    return R * c;
  };

  // fetch recent reports and filter client-side by distance
  const fetchNearbyReports = async (center?: { lat: number; lng: number }) => {
    setReportsLoading(true);
    try {
      const coll = collection(db, "reports");
      const q = query(coll, orderBy("createdAt", "desc"), limit(200));
      const snap = await getDocs(q);
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

      if (center) {
        const nearby = all
          .map((r) => {
            const lat = Number((r as any).lat);
            const lng = Number((r as any).lng);
            const dist = isFinite(lat) && isFinite(lng) ? haversineKm(center, { lat, lng }) : Infinity;
            return { ...r, distanceKm: Math.round(dist * 10) / 10 };
          })
          .filter((r) => r.distanceKm <= searchRadiusKm)
          .sort((a, b) => a.distanceKm - b.distanceKm);
        setNearbyReports(nearby);
      } else {
        setNearbyReports(all as any[]);
      }
    } catch (err) {
      console.error("fetch reports err", err);
      toast.error?.("Unable to load reports");
    } finally {
      setReportsLoading(false);
    }
  };

  useEffect(() => {
    fetchNearbyReports(myLocation || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myLocation, searchRadiusKm]);

  const handleAddReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast("Sign in to add reports");
      return;
    }

    // prefer selectedPlace coords, fallback to myLocation, fallback to manual
    const lat = selectedPlace?.lat ?? myLocation?.lat ?? Number(manualLat);
    const lng = selectedPlace?.lon ?? myLocation?.lng ?? Number(manualLng);

    if (!isFinite(Number(lat)) || !isFinite(Number(lng))) {
      toast("Location required. Allow browser location or select a place.");
      return;
    }

    if (!reportTitle.trim()) {
      toast("Title is required");
      return;
    }

    try {
      const coll = collection(db, "reports");
      await addDoc(coll, {
        title: reportTitle.trim(),
        description: reportDesc.trim(),
        lat: Number(lat),
        lng: Number(lng),
        locationName: selectedPlace?.name ?? (myLocationSource === "ip" ? "Approx. location (IP)" : null),
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
      setReportTitle("");
      setReportDesc("");
      setSelectedPlace(null);
      setLocQuery("");
      setLocSuggestions([]);
      toast.success?.("Report added");
      fetchNearbyReports(
        myLocation ?? (isFinite(Number(lat)) && isFinite(Number(lng)) ? { lat: Number(lat), lng: Number(lng) } : undefined)
      );
    } catch (err) {
      console.error("add report err", err);
      toast.error?.("Failed to add report");
    }
  };

  const refreshLocationAndReports = async () => {
    try {
      const pos = await getCurrentPosition({ timeout: 20000 });
      const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setMyLocation(coords);
      setMyLocationSource("gps");
      setLocationError(null);
      fetchNearbyReports(coords);
      toast.success?.("Location updated");
    } catch (err) {
      console.warn("loc error", err);
      const message = (err as Error).message ?? "Unable to get location";
      setLocationError(message);
      toast.error?.("Unable to get location: " + message);
    }
  };

  // --- location autocomplete (Nominatim) ---
  useEffect(() => {
    locAbortRef.current?.abort();
    if (!locQuery || locQuery.length < 3) {
      setLocSuggestions([]);
      setLocLoading(false);
      return;
    }

    const controller = new AbortController();
    locAbortRef.current = controller;
    setLocLoading(true);

    const timer = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          locQuery
        )}&addressdetails=1&limit=6`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { "Accept-Language": "en" },
        });
        if (!res.ok) throw new Error("Location lookup failed");
        const data = (await res.json()) as any[];
        setLocSuggestions(
          data.map((d) => ({
            display_name: d.display_name,
            lat: d.lat,
            lon: d.lon,
            type: d.type,
          }))
        );
      } catch (err) {
        if ((err as any)?.name !== "AbortError") {
          console.warn("nominatim err", err);
        }
      } finally {
        setLocLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [locQuery]);

  // click outside to close suggestions
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!suggestionsRef.current) return;
      if (!suggestionsRef.current.contains(e.target as Node)) {
        setLocSuggestions([]);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const pickSuggestion = (s: { display_name: string; lat: string; lon: string }) => {
    setSelectedPlace({ name: s.display_name, lat: Number(s.lat), lon: Number(s.lon) });
    setManualLat(s.lat);
    setManualLng(s.lon);
    setLocQuery(s.display_name);
    setLocSuggestions([]);
    toast.success?.("Location selected");
  };

  const clearLocationSelection = () => {
    setSelectedPlace(null);
    setLocQuery("");
    setLocSuggestions([]);
    setManualLat("");
    setManualLng("");
  };

  const fetchReportData = async () => {
    if (!dateRange.from || !dateRange.to) {
      toast.error("Please select a date range.");
      return;
    }

    setIsGenerating(true);
    setGeneratedReport(null);

    try {
      // Query by date range only to avoid composite index requirements.
      // We expect 'date' stored as ISO string or Firestore Timestamp; normalize later.
      const startIso = dateRange.from.toISOString();
      const endOfDay = new Date(dateRange.to);
      endOfDay.setHours(23, 59, 59, 999);
      const endIso = endOfDay.toISOString();

      const q = query(
        collection(db, "reportsData"),
        where("date", ">=", startIso),
        where("date", "<=", endIso),
        orderBy("date")
      );

      const snap = await getDocs(q);
      const fetched: ReportData[] = [];
      snap.forEach((doc) => {
        const d = doc.data() as any;
        // Normalize shape to ReportData as best-effort
        fetched.push({
          id: doc.id,
          location: d.location ?? { name: "Unknown", lat: d.lat ?? 0, lon: d.lon ?? 0 },
          date:
            typeof d.date === "string"
              ? d.date
              : d.date?.toDate
                ? d.date.toDate().toISOString()
                : new Date().toISOString(),
          traffic: d.traffic ?? { avgCongestionIndex: 0, peakCongestionTime: "", totalIncidents: 0 },
          airQuality: d.airQuality ?? { avgAQI: 0, dominantPollutant: "", unhealthyHours: 0 },
          co2Emissions: d.co2Emissions ?? { estimatedTons: 0, fuelWasteGallons: 0 },
          noiseLevels: d.noiseLevels ?? { avgdB: 0, peakdB: 0 },
        } as ReportData);
      });

      // Determine filter mode:
      // 1) If user provided selectedLocation (typed), filter by location.name match
      // 2) Else if selectedPlace present (autocomplete selection), filter by spatial proximity to that place using haversine and searchRadiusKm
      // 3) Else return all fetched
      let filtered: ReportData[] = fetched;

      if (selectedLocation && selectedLocation.trim()) {
        filtered = fetched.filter((r) => (r.location?.name ?? "").toLowerCase() === selectedLocation.trim().toLowerCase());
      } else if (selectedPlace) {
        const center = { lat: selectedPlace.lat, lng: selectedPlace.lon };
        filtered = fetched
          .map((r) => {
            const lat = Number(r.location?.lat ?? 0);
            const lon = Number(r.location?.lon ?? 0);
            const dist = isFinite(lat) && isFinite(lon) ? haversineKm(center, { lat, lng: lon }) : Infinity;
            return { ...r, _distanceKm: Math.round(dist * 10) / 10 };
          })
          .filter((r: any) => r._distanceKm <= searchRadiusKm)
          .sort((a: any, b: any) => (a._distanceKm ?? 0) - (b._distanceKm ?? 0));
      }

      // If no data found, generate a graceful mock dataset so UI and charts still show useful output.
      if (!filtered || filtered.length === 0) {
        const locationName = selectedLocation?.trim() || selectedPlace?.name || "Selected Area";
        const mock = generateMockReport(locationName, dateRange.from, dateRange.to);
        setGeneratedReport(mock);
        toast.success("No raw data found — showing a mock summary for preview.");
      } else {
        // Sort by date ISO
        filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        setGeneratedReport(filtered);
        toast.success("Report Generated!", { description: `Found ${filtered.length} data points.` });
      }
    } catch (err: unknown) {
      const msg = (err as any)?.message ?? String(err);
      // surface index guidance if applicable
      if (msg.includes("requires an index")) {
        toast.error("Firestore query requires an index. See console for link.");
        console.warn("Firestore index required. Open Firebase console to create the suggested index.");
      } else {
        console.error("Error fetching report data:", err);
        toast.error("Failed to generate report. See console for details.");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  if (loading || !user) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full">
          <p className="text-xl text-gray-700 font-nunito">Loading reports...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto space-y-8 p-6">
        <h1 className="text-4xl font-extrabold text-rose-700 mb-6">Reports & Analytics</h1>

        {/* Top: My location + Add report (pink themed, cleaner spacing) */}
        <Card className="shadow-lg border-pink-50">
          <CardHeader>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 w-full">
              <div>
                <CardTitle className="text-2xl font-semibold text-rose-700">
                  My Location & Quick Report
                </CardTitle>
                <CardDescription className="text-sm text-gray-600">
                  Show your current location and add a quick report nearby.
                </CardDescription>
              </div>

              <div className="text-right">
                {myLocation ? (
                  <div className="text-sm text-rose-700">
                    <div className="flex items-center gap-3">
                      <div className="text-xs text-gray-500">Location</div>
                      <div className="inline-flex items-center gap-2">
                        <code className="px-2 py-1 rounded bg-rose-50 border border-rose-100 text-rose-700 text-xs">
                          {myLocation.lat.toFixed(4)}, {myLocation.lng.toFixed(4)}
                        </code>
                        {myLocationSource === "ip" && (
                          <span className="text-xs px-2 py-1 rounded bg-rose-100 text-rose-700">approx. (IP)</span>
                        )}
                        {myLocationSource === "manual" && (
                          <span className="text-xs px-2 py-1 rounded bg-rose-100 text-rose-700">manual</span>
                        )}
                        <Button size="sm" onClick={refreshLocationAndReports} className="bg-pink-100 text-pink-700 hover:bg-pink-200">
                          Refresh
                        </Button>
                      </div>
                    </div>
                    {locationError && <div className="mt-2 text-xs text-rose-600">{locationError}</div>}
                  </div>
                ) : (
                  <div className="text-sm text-gray-500">
                    <div>Location not available</div>
                    {locationError && <div className="mt-2 text-xs text-rose-600">{locationError}</div>}
                    <div className="mt-3 flex items-center gap-2">
                      <Button size="sm" onClick={useIpFallback} className="bg-pink-100 text-pink-700 hover:bg-pink-200">
                        Use IP fallback
                      </Button>
                      <input
                        placeholder="lat"
                        value={manualLat}
                        onChange={(e) => setManualLat(e.target.value)}
                        className="w-20 px-2 py-1 rounded border text-sm"
                      />
                      <input
                        placeholder="lng"
                        value={manualLng}
                        onChange={(e) => setManualLng(e.target.value)}
                        className="w-20 px-2 py-1 rounded border text-sm"
                      />
                      <Button size="sm" onClick={applyManualCoords} className="bg-rose-100 text-rose-700 hover:bg-rose-200">
                        Apply
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-2">
            <form onSubmit={handleAddReport} className="grid gap-3 md:grid-cols-4 items-end">
              <div className="md:col-span-1">
                <Label className="text-sm">Title</Label>
                <Input placeholder="Pothole on Main St" value={reportTitle} onChange={(e) => setReportTitle(e.target.value)} />
              </div>

              {/* Location autocomplete field */}
              <div className="md:col-span-2 relative" ref={suggestionsRef}>
                <Label className="text-sm">Location (search)</Label>
                <Input
                  placeholder="Search an address or area"
                  value={locQuery}
                  onChange={(e) => {
                    setLocQuery(e.target.value);
                    setSelectedPlace(null);
                  }}
                />
                {/* suggestions dropdown */}
                {locSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-56 overflow-auto">
                    {locSuggestions.map((s, i) => (
                      <button key={i} type="button" onClick={() => pickSuggestion(s)} className="w-full text-left px-3 py-2 hover:bg-rose-50">
                        <div className="text-sm text-rose-700 truncate">{s.display_name}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{s.type}</div>
                      </button>
                    ))}
                  </div>
                )}

                {locLoading && <div className="absolute right-2 top-9 text-xs text-gray-400">Searching...</div>}

                {selectedPlace && (
                  <div className="mt-2 inline-flex items-center space-x-2">
                    <code className="px-2 py-1 rounded bg-rose-50 border border-rose-100 text-rose-700 text-xs">{selectedPlace.name}</code>
                    <code className="px-2 py-1 rounded bg-rose-50 border border-rose-100 text-rose-700 text-xs">{selectedPlace.lat.toFixed(4)}, {selectedPlace.lon.toFixed(4)}</code>
                    <Button size="sm" onClick={clearLocationSelection} className="bg-rose-100 text-rose-700 hover:bg-rose-200">Clear</Button>
                  </div>
                )}

                <p className="text-xs text-gray-500 mt-2">Selecting a place will use its coordinates for the report.</p>
              </div>

              <div className="md:col-span-1 flex flex-col justify-between">
                <div className="flex items-center space-x-2">
                  <Label className="whitespace-nowrap text-sm">Radius (km)</Label>
                  <Input type="number" value={searchRadiusKm} onChange={(e) => setSearchRadiusKm(Number(e.target.value))} className="w-24" />
                  <span className="text-sm text-gray-500">for filtering</span>
                </div>
                <div className="flex justify-end mt-2">
                  <Button type="submit" className="bg-pink-500 hover:bg-pink-600 text-white">Add Report</Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Nearby reports list */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-2xl font-semibold text-rose-700">Nearby Reports</h2>
            <div className="text-sm text-gray-600 flex items-center gap-3">
              <span>Radius: <strong className="text-rose-700">{searchRadiusKm} km</strong></span>
              <Button size="sm" onClick={() => fetchNearbyReports(myLocation || undefined)} className="bg-pink-100 text-pink-700 hover:bg-pink-200">Refresh</Button>
            </div>
          </div>

          <div className="space-y-3">
            {reportsLoading ? (
              <Card><CardContent><p className="text-sm text-gray-500">Loading reports...</p></CardContent></Card>
            ) : nearbyReports.length === 0 ? (
              <Card><CardContent><p className="text-sm text-gray-500">No reports in the selected radius.</p></CardContent></Card>
            ) : (
              nearbyReports.map((r) => (
                <Card key={r.id} className="border-rose-100">
                  <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-rose-700 truncate">{r.title}</h3>
                      <p className="text-sm text-gray-600 truncate">{r.description}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        {r.locationName ? <span className="mr-2">📍 {r.locationName}</span> : null}
                        {!r.locationName && r.lat && r.lng ? (
                          <span className="mr-2">📍 {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}</span>
                        ) : null}
                        {r.distanceKm != null ? <span> • {r.distanceKm} km</span> : ""}
                        {r.createdAt?.toDate ? " • " + new Date(r.createdAt.toDate()).toLocaleString() : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-rose-500 font-medium">{r.distanceKm != null ? `${r.distanceKm} km` : ""}</p>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </section>

        {/* Generate Custom Report (preserved) */}
        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold text-gray-800">Generate Custom Report</CardTitle>
            <CardDescription>Select criteria to generate detailed reports.</CardDescription>
          </CardHeader>
          <CardContent className="grid md:grid-cols-3 gap-6">
            <div className="grid gap-2">
              <Label htmlFor="location">Location (type or use search above)</Label>
              <Input
                id="location"
                placeholder="Type location name (or click 'Use selection' to use the search result)"
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
              />
              <div className="mt-2 flex items-center gap-2">
                <Button size="sm" onClick={() => {
                  if (selectedPlace) {
                    setSelectedLocation(selectedPlace.name);
                    toast.success?.("Using selected search place for report");
                  } else if (myLocation) {
                    setSelectedLocation(`Lat ${myLocation.lat.toFixed(4)}, Lon ${myLocation.lng.toFixed(4)}`);
                    toast.success?.("Using your current location label for report");
                  } else {
                    toast.error?.("No place selected or location available");
                  }
                }} className="bg-pink-100 text-pink-700 hover:bg-pink-200">
                  Use selection
                </Button>
                <div className="text-xs text-gray-500">Or type a location name to match report data.</div>
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Date From</Label>
              <Input type="date" value={dateRange.from ? format(dateRange.from, "yyyy-MM-dd") : ""} onChange={(e) => setDateRange((d) => ({ ...d, from: e.target.value ? new Date(e.target.value) : undefined }))} />
            </div>

            <div className="grid gap-2">
              <Label>Date To</Label>
              <Input type="date" value={dateRange.to ? format(dateRange.to, "yyyy-MM-dd") : ""} onChange={(e) => setDateRange((d) => ({ ...d, to: e.target.value ? new Date(e.target.value) : undefined }))} />
            </div>

            <div className="md:col-span-3 flex items-center justify-end space-x-2 mt-2">
              <Button onClick={fetchReportData} className="bg-pink-500 hover:bg-pink-600 text-white" disabled={isGenerating}>
                {isGenerating ? "Generating..." : "Generate Report"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Render generated report summary (if any) */}
        {generatedReport && generatedReport.length > 0 && (
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl text-rose-700">Generated Report — {selectedLocation}</CardTitle>
              <CardDescription>Summary over selected date range</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="bg-rose-50 p-4 rounded">
                  <h4 className="text-sm font-medium text-rose-700">Avg AQI</h4>
                  <div className="text-2xl font-bold text-rose-700">
                    {Math.round(generatedReport.reduce((s, r) => s + (r.airQuality?.avgAQI ?? 0), 0) / generatedReport.length)}
                  </div>
                </div>
                <div className="bg-rose-50 p-4 rounded">
                  <h4 className="text-sm font-medium text-rose-700">Avg Congestion</h4>
                  <div className="text-2xl font-bold text-rose-700">
                    {Math.round(generatedReport.reduce((s, r) => s + (r.traffic?.avgCongestionIndex ?? 0), 0) / generatedReport.length)}
                  </div>
                </div>
                <div className="bg-rose-50 p-4 rounded">
                  <h4 className="text-sm font-medium text-rose-700">Avg Noise (dB)</h4>
                  <div className="text-2xl font-bold text-rose-700">
                    {Math.round(generatedReport.reduce((s, r) => s + (r.noiseLevels?.avgdB ?? 0), 0) / generatedReport.length)}
                  </div>
                </div>
              </div>

              <div className="mt-6 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={generatedReport.map((g) => ({ date: g.date, aqi: g.airQuality?.avgAQI ?? 0 }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#fce8f3" />
                    <XAxis dataKey="date" tick={{ fill: "#6b2150" }} />
                    <YAxis tick={{ fill: "#6b2150" }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="aqi" stroke="#ff4da6" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
// ...existing code...