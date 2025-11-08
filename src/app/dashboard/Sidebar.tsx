// src/components/dashboard/Sidebar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MdDashboard,
  MdAccountCircle,
  MdSettings,
  MdOutlineReport,
  MdOutlineTraffic,
} from "react-icons/md";
import { PiHeartbeatLight } from "react-icons/pi"; // Using PiHeartbeatLight for eco-impact

export function Sidebar() {
  const pathname = usePathname();

  const navItems = [
    {
      name: "Dashboard",
      href: "/dashboard",
      icon: <MdDashboard className="h-5 w-5" />,
    },
    {
      name: "Profile",
      href: "/dashboard/profile",
      icon: <MdAccountCircle className="h-5 w-5" />,
    },
    {
      name: "Traffic",
      href: "/dashboard/traffic",
      icon: <MdOutlineTraffic className="h-5 w-5" />,
    },
    {
      name: "Eco-Impact",
      href: "/dashboard/eco-impact",
      icon: <PiHeartbeatLight className="h-5 w-5" />,
    },
    {
      name: "Reports",
      href: "/dashboard/reports",
      icon: <MdOutlineReport className="h-5 w-5" />,
    },
    {
      name: "Settings",
      href: "/dashboard/settings",
      icon: <MdSettings className="h-5 w-5" />,
    },
  ];

  return (
    <aside className="w-64 bg-white p-6 shadow-xl rounded-r-3xl flex flex-col justify-between border-r border-gray-100">
      <div>
        <div className="flex items-center space-x-2 mb-10 pl-2">
          {/* Cute brain logo from mockup */}
          <img src="/urban-brain-logo.svg" alt="Urban Pulse Logo" className="h-10 w-10" />
          <span className="font-nunito text-2xl font-extrabold text-urban-purple-700">
            Urban Pulse
          </span>
        </div>
        <nav className="space-y-4">
          {navItems.map((item) => (
            <Link key={item.name} href={item.href} passHref>
              <div
                className={`flex items-center space-x-3 p-3 rounded-xl transition-all duration-200
                  ${
                    pathname === item.href
                      ? "bg-urban-pink-100 text-urban-pink-700 font-semibold shadow-md"
                      : "text-gray-600 hover:bg-gray-50 hover:text-gray-800"
                  }`}
              >
                {item.icon}
                <span className="text-lg">{item.name}</span>
              </div>
            </Link>
          ))}
        </nav>
      </div>
      {/* Profile section at the bottom (as seen in mockup) - placeholder for now */}
      <div className="mt-8 pt-4 border-t border-gray-100">
        <div className="flex items-center space-x-3 p-3 rounded-xl text-gray-600">
            <MdAccountCircle className="h-6 w-6" />
            <span className="text-lg">My Account</span>
        </div>
      </div>
    </aside>
  );
}