// middleware.ts
import { NextRequest, NextResponse } from "next/server";

// This pattern should match your authentication route
const PUBLIC_FILE = /\.(.*)$/; // Files in /public

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow requests to public files, API routes, and the authentication page
  // The Firebase client-side SDK handles auth state in the browser.
  if (
    pathname.startsWith("/auth") || // Your auth page
    pathname.startsWith("/_next") || // Next.js internal paths
    pathname.startsWith("/api") || // API routes if you have any
    pathname.startsWith("/static") || // Static assets
    pathname.startsWith("/favicon.ico") ||
    PUBLIC_FILE.test(pathname) // Other public files
  ) {
    return NextResponse.next();
  }

  // Check if the user is authenticated (simplified check for middleware)
  // In a real app, you might check a token or cookie here
  // For now, we'll redirect to /auth if trying to access dashboard and not authenticated
  // We don't have server-side auth easily accessible here without more complex setup.
  // This middleware is mainly for route protection, actual user data comes from AuthContext.

  // For a simple client-side check, we can redirect based on cookies if needed.
  // For now, let's assume if they hit /dashboard and are not authed, they should go to /auth.
  // We'll rely on the client-side AuthContext to truly manage user state and redirect.

  // If you try to access /dashboard without being "logged in" from the client context,
  // the client-side AuthContext will redirect you from /dashboard to /auth.
  // This middleware ensures that if for some reason, the client-side redirect fails
  // or a direct access attempt is made, they are pushed back to /auth.

  // This is a basic example. For robust server-side protection, you'd typically
  // parse a session cookie or token here to verify authentication.
  // For a prototype using Firebase client SDK, AuthContext handles most client-side redirects.

  // If the user tries to access /dashboard and is not on the auth page, redirect them.
  // The actual check if `user` exists will happen on the client in the dashboard component.
  // This middleware primarily prevents direct server-side rendering of protected pages
  // without any form of authentication check.
  if (pathname.startsWith("/dashboard") && !req.cookies.has("firebase_token_or_session")) {
    // A simple cookie check or similar can be used here.
    // For now, we'll let the client-side AuthContext handle the redirect
    // more accurately based on `onAuthStateChanged`.
    // This middleware primarily ensures that if someone tries to navigate
    // directly to /dashboard without any prior client-side auth, they get redirected.
    return NextResponse.redirect(new URL("/auth", req.url));
  }


  return NextResponse.next();
}

// Define which paths the middleware should apply to
export const config = {
  matcher: ["/dashboard/:path*", "/"], // Protect dashboard and potentially the root if you want to redirect logged-in users from root.
};