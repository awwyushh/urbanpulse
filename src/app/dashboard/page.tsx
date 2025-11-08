// ...existing code...
"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { scaleLinear } from "d3-scale";

/* Dynamically import the map to avoid SSR/window errors
   Loader returns the component itself so React.lazy/dynamic receives a component */
const InteractiveMap = dynamic<React.ComponentType<any>>(
  async () => {
    const mod = await import("@/components/dashboard/InteractiveMap");
    const Comp =
      (mod.default ?? (mod as any).InteractiveMap) as React.ComponentType<any> | undefined;
    if (!Comp) {
      return () => null;
    }
    return Comp;
  },
  {
    ssr: false,
    loading: () => (
      <div className="h-64 flex items-center justify-center text-gray-500">
        Loading map...
      </div>
    ),
  }
);

/* Pink theme palette + small d3 scale example */
const PINKS = ["#ffe6f0", "#ffb3d9", "#ff7fbf", "#ff4da6", "#ff1a8c"];
const pinkScale = scaleLinear<string>()
  .domain([0, 100])
  .range([PINKS[0], PINKS[PINKS.length - 1]]);

/* Mock data */
const trafficData = Array.from({ length: 12 }).map((_, i) => ({
  time: `${i}:00`,
  vehicles: Math.round(30 + 40 * Math.sin((i / 12) * Math.PI * 2) + Math.random() * 10),
}));

const ecoData = [
  { name: "CO2 (kg)", value: 68 },
  { name: "Green Trips (%)", value: 32 },
];

const routesData = [
  { route: "A → B", ecoScore: 78 },
  { route: "C → D", ecoScore: 65 },
  { route: "E → F", ecoScore: 52 },
];

const aqiValue = 42; // mock AQI, 0-100 scaled for visual

/* Small chart components */
function TrafficChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={trafficData}>
        <CartesianGrid strokeDasharray="3 3" stroke="#fce8f3" />
        <XAxis dataKey="time" tick={{ fill: "#6b2150" }} />
        <YAxis tick={{ fill: "#6b2150" }} />
        <Tooltip
          contentStyle={{ background: "#fff0f6", border: "1px solid #ffd6e8" }}
          itemStyle={{ color: "#6b2150" }}
        />
        <Line
          type="monotone"
          dataKey="vehicles"
          stroke="#ff4da6"
          strokeWidth={3}
          dot={{ r: 3, fill: "#ff1a8c" }}
          activeDot={{ r: 6 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

function EcoChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={ecoData}>
        <defs>
          <linearGradient id="pinkGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff7fbf" stopOpacity={0.9} />
            <stop offset="100%" stopColor="#ffe6f0" stopOpacity={0.3} />
          </linearGradient>
        </defs>
        <XAxis dataKey="name" tick={{ fill: "#6b2150" }} />
        <YAxis tick={{ fill: "#6b2150" }} />
        <Tooltip
          contentStyle={{ background: "#fff4fb", border: "1px solid #ffd6e8" }}
          itemStyle={{ color: "#6b2150" }}
        />
        <Area type="monotone" dataKey="value" stroke="#ff4da6" fill="url(#pinkGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function RoutesChart() {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={routesData} layout="vertical" margin={{ left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#fce8f3" />
        <XAxis type="number" tick={{ fill: "#6b2150" }} />
        <YAxis type="category" dataKey="route" tick={{ fill: "#6b2150" }} />
        <Tooltip contentStyle={{ background: "#fff0f6", border: "1px solid #ffd6e8" }} />
        <Bar dataKey="ecoScore" fill="#ff79a8">
          {routesData.map((entry, idx) => (
            <Cell key={`cell-${idx}`} fill={pinkScale(entry.ecoScore)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function AQIChart() {
  // simple circular gauge using a pie, showing aqiValue (pink) vs remaining (light)
  const pieData = [
    { name: "aqi", value: aqiValue },
    { name: "rest", value: 100 - aqiValue },
  ];
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={pieData}
          innerRadius="65%"
          outerRadius="95%"
          startAngle={180}
          endAngle={-180}
          dataKey="value"
        >
          <Cell key="aqi" fill="#ff4da6" />
          <Cell key="rest" fill="#ffe6f0" />
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/auth");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-xl text-gray-700 font-nunito">Loading Urban Pulse...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const displayName = user?.displayName ?? user?.email ?? "User";

  return (
    <DashboardLayout>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Welcome Card */}
        <Card className="col-span-full bg-white p-6 rounded-xl shadow-md text-center text-gray-700">
          <CardTitle className="text-2xl font-bold mb-2" style={{ color: "#6b2150" }}>
            Welcome, {displayName}!
          </CardTitle>
          <CardDescription className="text-lg">Your smart city insights are here.</CardDescription>
        </Card>

        {/* Interactive Map (wrapped in Card for consistent styling) */}
        <Card className="col-span-full lg:col-span-2 bg-white p-4 rounded-xl shadow-md">
          <CardHeader className="p-0 pb-4">
            <CardTitle className="text-lg font-semibold" style={{ color: "#6b2150" }}>
              City Map
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {/* Constrain overflow so the map can't escape the card */}
            <div className="h-80 w-full overflow-hidden rounded-lg">
              {/* allow the map to expand inside but clipped by parent */}
              <div className="h-full w-full">
                <InteractiveMap />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Traffic Forecast */}
        <Card className="bg-white p-4 rounded-xl shadow-md flex flex-col justify-between h-64">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-xl font-semibold" style={{ color: "#6b2150" }}>
              Traffic Forecast (Next Hours)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 h-48">
            <TrafficChart />
          </CardContent>
        </Card>

        {/* Eco-impact Snapshot */}
        <Card className="bg-white p-4 rounded-xl shadow-md h-64 flex flex-col justify-between">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-xl font-semibold" style={{ color: "#6b2150" }}>
              Eco-impact Snapshot
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 h-48">
            <EcoChart />
          </CardContent>
        </Card>

        {/* Sustainable Route Suggestion */}
        <Card className="bg-white p-4 rounded-xl shadow-md h-64 flex flex-col justify-between">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-xl font-semibold" style={{ color: "#6b2150" }}>
              Sustainable Route Suggestion
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 h-48">
            <RoutesChart />
          </CardContent>
        </Card>

        {/* Air Quality Index (AQI) */}
        <Card className="bg-white p-4 rounded-xl shadow-md h-64 flex flex-col justify-between">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-xl font-semibold" style={{ color: "#6b2150" }}>
              Air Quality Index (AQI)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-2 h-48 flex items-center justify-center">
            <div className="w-40 h-40">
              <AQIChart />
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
// ...existing code...