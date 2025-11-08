// src/components/dashboard/DashboardLayout.tsx
import { ReactNode } from "react";
import { Sidebar } from "../../app/dashboard/Sidebar";
import { Header } from "./Header";

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen bg-gray-50 font-nunito">
      <Sidebar />
      <div className="flex flex-col flex-1">
        <Header />
        <main className="flex-1 p-8 bg-gradient-to-br from-urban-blue-50 via-urban-pink-50 to-urban-green-50">
          {children}
        </main>
      </div>
    </div>
  );
}