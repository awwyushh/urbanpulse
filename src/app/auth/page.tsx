// src/app/auth/page.tsx
"use client";

import { useState, useEffect } from "react"; // Import useEffect
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { login, signup, signInWithGoogle, user, loading } = useAuth(); // Also get 'loading'
  const router = useRouter();

  // --- FIX STARTS HERE ---
  useEffect(() => {
    // Only redirect if not loading AND user is authenticated
    if (!loading && user) {
      router.push("/dashboard");
    }
  }, [user, loading, router]); // Depend on user, loading, and router

  // If we're still loading or user is already present (and useEffect will redirect),
  // show a loading state or nothing for a moment.
  if (loading || user) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-purple-100 via-pink-100 to-red-100">
        <p className="text-xl text-gray-700">Loading...</p>
      </div>
    );
  }
  // --- FIX ENDS HERE ---

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, password);
      }
      // No need to push here, useEffect will handle it
    } catch (err) {
      console.log(err)
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      await signInWithGoogle();
      // No need to push here, useEffect will handle it
    } catch (err) {
       console.log(err)
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-purple-100 via-pink-100 to-red-100">
      <Card className="w-full max-w-md p-6 shadow-xl rounded-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl font-bold text-gray-800">
            {isLogin ? "Welcome Back!" : "Join Urban Pulse"}
          </CardTitle>
          <p className="text-sm text-gray-500 mt-2">
            {isLogin ? "Sign in to your account" : "Create your account"}
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <Button type="submit" className="w-full bg-indigo-500 hover:bg-indigo-600 text-white">
              {isLogin ? "Login" : "Sign Up"}
            </Button>
          </form>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t"></span>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-gray-500">Or continue with</span>
            </div>
          </div>
          <Button
            onClick={handleGoogleSignIn}
            variant="outline"
            className="w-full flex items-center justify-center space-x-2 border-gray-300 hover:bg-gray-50"
          >
            <img src="/google-icon.svg" alt="Google" className="h-5 w-5" />
            <span>Google</span>
          </Button>
          <p className="mt-6 text-center text-sm text-gray-500">
            {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
            <Button
              variant="link"
              onClick={() => setIsLogin(!isLogin)}
              className="text-indigo-600 hover:text-indigo-700 p-0 h-auto"
            >
              {isLogin ? "Sign up" : "Login"}
            </Button>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}