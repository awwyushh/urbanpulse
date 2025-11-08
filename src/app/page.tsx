// src/app/page.tsx
"use client";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";

export default function Home() {
  const { user, logout, loading } = useAuth();

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center p-24">
        <h1 className="text-2xl font-bold text-gray-700">Loading...</h1>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gradient-to-br from-purple-50 via-pink-50 to-red-50">
      <div className="text-center bg-white p-10 rounded-xl shadow-2xl">
        <h1 className="text-5xl font-extrabold text-indigo-700 mb-6">
          Welcome to Urban Pulse!
        </h1>
        <p className="text-xl text-gray-600 mb-10 max-w-lg mx-auto">
          Your smart city brain for traffic, eco-impact, and sustainable routes.
        </p>
        {!user ? (
          <Link href="/auth">
            <Button className="bg-pink-500 hover:bg-pink-600 text-white font-bold py-3 px-8 rounded-full shadow-lg text-lg transition-all duration-300 transform hover:scale-105">
              Get Started
            </Button>
          </Link>
        ) : (
          <div className="space-x-4">
            <Link href="/dashboard">
              <Button className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 px-8 rounded-full shadow-lg text-lg transition-all duration-300 transform hover:scale-105">
                Go to Dashboard
              </Button>
            </Link>
            <Button
              onClick={logout}
              className="bg-red-400 hover:bg-red-500 text-white font-bold py-3 px-8 rounded-full shadow-lg text-lg transition-all duration-300 transform hover:scale-105"
            >
              Logout
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}