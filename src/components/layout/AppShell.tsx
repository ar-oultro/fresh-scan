"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ScanBarcode,
  CalendarClock,
  SlidersHorizontal,
  ClipboardList,
  Truck,
  Map,
  ShieldCheck,
  Snowflake,
  Moon,
  Sun,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { href: "/scan", label: "Quét mã PWA", shortLabel: "Quét mã", icon: ScanBarcode, primary: true },
  { href: "/products", label: "Theo dõi HSD", shortLabel: "Theo dõi HSD", icon: CalendarClock },
  { href: "/pending", label: "Hàng chờ xử lý", shortLabel: "Chờ xử lý", icon: ClipboardList },
  { href: "/suppliers", label: "Nhà cung cấp", shortLabel: "NCC", icon: Truck },
  { href: "/handling-rules", label: "Phương án cận date", shortLabel: "Phương án", icon: SlidersHorizontal },
  { href: "/map", label: "Sơ đồ 2D", shortLabel: "Sơ đồ", icon: Map },
  { href: "/users", label: "Tài khoản & Quyền", shortLabel: "Phân quyền", icon: ShieldCheck },
];

const MOBILE_NAV = NAV_ITEMS.slice(0, 5);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const saved = localStorage.getItem("freshscan-theme");
    const isDark =
      saved === "dark" ||
      (!saved && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("freshscan-theme", next ? "dark" : "light");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center">
              <Snowflake className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 leading-tight">FreshScan</div>
              <div className="text-xs text-slate-500">Theo dõi HSD Đông – Mát</div>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
            title={dark ? "Chuyển sang Giao diện Sáng" : "Chuyển sang Giao diện Tối"}
          >
            {dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors",
                  active
                    ? "bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className={cn("w-5 h-5", active ? "text-sky-600 dark:text-sky-400" : "text-slate-400")} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 text-xs text-slate-400">
          FreshScan v1.1 • Siêu thị nội bộ
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
          <span className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center">
            <Snowflake className="w-4 h-4" />
          </span>
          <span>FreshScan</span>
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Đổi giao diện Sáng/Tối"
          >
            {dark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
          <Link
            href="/handling-rules"
            className={cn(
              "p-2 rounded-lg text-slate-600",
              pathname === "/handling-rules" && "bg-sky-50 text-sky-700"
            )}
            aria-label="Phương án cận date"
          >
            <SlidersHorizontal className="w-5 h-5" />
          </Link>
          <Link
            href="/map"
            className={cn(
              "p-2 rounded-lg text-slate-600",
              pathname === "/map" && "bg-sky-50 text-sky-700"
            )}
            aria-label="Sơ đồ 2D"
          >
            <Map className="w-5 h-5" />
          </Link>
          <Link
            href="/users"
            className={cn(
              "p-2 rounded-lg text-slate-600",
              pathname === "/users" && "bg-sky-50 text-sky-700"
            )}
            aria-label="Phân quyền"
          >
            <ShieldCheck className="w-5 h-5" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8 min-w-0">
        <div className="max-w-7xl mx-auto p-4 md:p-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 h-16">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                active ? "text-sky-600 dark:text-sky-400" : "text-slate-500"
              )}
            >
              <div
                className={cn(
                  "p-1.5 rounded-xl",
                  item.primary && "bg-sky-600 text-white shadow-sm",
                  !item.primary && active && "bg-sky-50 dark:bg-sky-950 text-sky-600"
                )}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
