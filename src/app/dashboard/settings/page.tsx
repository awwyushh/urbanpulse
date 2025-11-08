// src/app/dashboard/settings/page.tsx
"use client";

import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

// Add Switch and Select components if you haven't already
// pnpm dlx shadcn-ui@latest add switch
// pnpm dlx shadcn-ui@latest add select

export default function SettingsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  // State for various settings
  const [receiveNotifications, setReceiveNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(false); // For future dark mode
  const [preferredTrafficLayer, setPreferredTrafficLayer] = useState("realtime");
  const [defaultCity, setDefaultCity] = useState("");
  const [dataRetentionDays, setDataRetentionDays] = useState("30"); // Example

  useEffect(() => {
    if (!loading && !user) {
      router.push("/auth");
    }
    // In a real app, you'd load user-specific settings here from Firestore
    // For now, these are mock initial states.
    setDefaultCity("New York"); // Example default
  }, [user, loading, router]);

  const handleSaveChanges = () => {
    // In a real app, you'd save these settings to Firestore for the user
    console.log("Saving settings:", {
      receiveNotifications,
      darkMode,
      preferredTrafficLayer,
      defaultCity,
      dataRetentionDays,
    });
    toast.success("Settings Saved!")
  };

  if (loading || !user) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full">
          <p className="text-xl text-gray-700 font-nunito">Loading settings...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-8 p-4">
        <h1 className="text-4xl font-extrabold text-urban-purple-700 mb-6">Settings</h1>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold text-gray-800">General Preferences</CardTitle>
            <CardDescription>Customize your overall Urban Pulse experience.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex items-center justify-between">
              <Label htmlFor="notifications" className="text-base">
                Receive Notifications
                <p className="text-sm text-gray-500 font-normal">Get alerts for congestion or air quality.</p>
              </Label>
              <Switch
                id="notifications"
                checked={receiveNotifications}
                onCheckedChange={setReceiveNotifications}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="darkMode" className="text-base">
                Dark Mode (Coming Soon!)
                <p className="text-sm text-gray-500 font-normal">Switch between light and dark themes.</p>
              </Label>
              <Switch
                id="darkMode"
                checked={darkMode}
                onCheckedChange={setDarkMode}
                disabled // Disabled for prototype
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="defaultCity" className="text-base">Default City</Label>
              <Input
                id="defaultCity"
                value={defaultCity}
                onChange={(e) => setDefaultCity(e.target.value)}
                placeholder="e.g., New York, Mumbai"
              />
              <p className="text-sm text-gray-500">
                This will be the default city displayed on your dashboard map.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold text-gray-800">Data & Visualization</CardTitle>
            <CardDescription>Control how data is displayed and managed.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="grid gap-2">
              <Label htmlFor="trafficLayer" className="text-base">
                Preferred Traffic Map Layer
                <p className="text-sm text-gray-500 font-normal">Choose default view for traffic.</p>
              </Label>
              <Select value={preferredTrafficLayer} onValueChange={setPreferredTrafficLayer}>
                <SelectTrigger id="trafficLayer" className="w-[180px]">
                  <SelectValue placeholder="Select a layer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="realtime">Real-time Traffic</SelectItem>
                  <SelectItem value="congestion">Congestion Hotspots</SelectItem>
                  <SelectItem value="ecoimpact">Eco-Impact Overlay</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="dataRetention">Data Retention Period</Label>
              <Select value={dataRetentionDays} onValueChange={setDataRetentionDays}>
                <SelectTrigger id="dataRetention" className="w-[180px]">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">7 Days</SelectItem>
                  <SelectItem value="30">30 Days</SelectItem>
                  <SelectItem value="90">90 Days</SelectItem>
                  <SelectItem value="365">1 Year</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-sm text-gray-500">
                How long historical data will be stored and available for your analytics.
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button onClick={handleSaveChanges} className="bg-urban-purple-500 hover:bg-urban-purple-600 text-white">
            Save All Settings
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}