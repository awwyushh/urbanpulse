// src/app/dashboard/profile/page.tsx
"use client";

import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner"; // For notifications (install later)
import { updateProfile } from "firebase/auth"; // For updating Firebase user profile
// import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"; // If you need a delete account dialog

export default function ProfilePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/auth");
    } else if (user) {
      setDisplayName(user.displayName || "");
      setPhotoURL(user.photoURL || "");
    }
  }, [user, loading, router]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsUpdating(true);
    try {
      await updateProfile(user, {
        displayName: displayName,
        // photoURL: photoURL, // Photo URL update requires file upload logic (more complex for prototype)
      });
      // Force a refresh of the user object in context if possible, or reload page
      // For now, let's just show a toast.
      toast("Profile Updated!",{
        description: "Your display name has been saved.",
        className: "bg-urban-green-50 border-urban-green-200 text-urban-green-700", // Will define this variant in globals.css or component
      });
    } catch (error: unknown) {
      console.error("Error updating profile:", error);
      toast("Update Failed",{
        description: error instanceof Error ? error.message : String(error),
        className: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading || !user) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-full">
          <p className="text-xl text-gray-700 font-nunito">Loading profile...</p>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-8 p-4">
        <h1 className="text-4xl font-extrabold text-urban-purple-700 mb-6">Your Profile</h1>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold text-gray-800">Basic Information</CardTitle>
            <CardDescription>View and update your personal details.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex flex-col items-center sm:flex-row sm:items-start space-y-4 sm:space-y-0 sm:space-x-6">
              <Avatar className="h-24 w-24 border-4 border-urban-pink-200 shadow-sm">
                <AvatarImage src={user.photoURL || "/avatars/01.png"} alt={user.displayName || "User"} />
                <AvatarFallback className="text-3xl font-bold bg-urban-pink-100 text-urban-pink-700">
                  {user.displayName ? user.displayName[0].toUpperCase() : user.email?.[0]?.toUpperCase() || "UP"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 text-center sm:text-left">
                <h2 className="text-2xl font-bold text-gray-900">{user.displayName || "Urban Pulse User"}</h2>
                <p className="text-gray-600">{user.email}</p>
                {/* For actual photo upload, you'd need file input and storage logic */}
                {/* <Button variant="outline" size="sm" className="mt-2">Change Photo</Button> */}
              </div>
            </div>

            <Separator className="my-4" />

            <form onSubmit={handleUpdateProfile} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="displayName">Display Name</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your Name"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  value={user.email || ""}
                  readOnly // Email changes are more complex, often require re-authentication
                  className="bg-gray-50 cursor-not-allowed"
                />
                <p className="text-sm text-gray-500">
                  To change your email, please go to your Firebase account settings.
                </p>
              </div>
              <Button type="submit" disabled={isUpdating} className="w-full sm:w-auto bg-urban-green-500 hover:bg-urban-green-600 text-white">
                {isUpdating ? "Saving..." : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Password Reset / Delete Account (optional for prototype) */}
        <Card className="shadow-lg border-red-200">
          <CardHeader>
            <CardTitle className="text-2xl font-semibold text-red-700">Account Actions</CardTitle>
            <CardDescription>Manage your account security and data.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-4">
            <Button variant="outline" className="text-urban-blue-600 hover:bg-urban-blue-50">
              Change Password
            </Button>
            {/* Delete Account might require a confirmation dialog */}
            <Button variant="destructive" className="bg-red-500 hover:bg-red-600">
              Delete Account
            </Button>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}