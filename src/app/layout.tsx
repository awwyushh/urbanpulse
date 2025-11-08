// src/app/layout.tsx
import type { Metadata } from "next";
import { Inter, Nunito } from "next/font/google"; // Import Nunito
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "sonner";

// Configure Nunito with desired weights
const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-nunito", // Add as a CSS variable
  display: "swap",
});

const inter = Inter({ subsets: ["latin"] }); // Keep Inter for fallback or specific use

export const metadata: Metadata = {
  title: "Urban Pulse",
  description: "Smart urban traffic & eco-impact analytics platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${nunito.variable}`}>
      <body className={inter.className}> {/* Inter as fallback or default */}
        <AuthProvider>{children}</AuthProvider>
        <Toaster />
      </body>
    </html>
  );
}