"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  ScanBarcode,
  CalendarCheck2,
  CalendarClock,
  Package,
  ClipboardList,
  Truck,
  Map as MapIcon,
  Wrench,
  Trash2,
  Settings,
  Menu,
  X,
  WifiOff,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/components/settings/SettingsContext";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  primary?: boolean;
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { href: "/scan", label: "Quét mã PWA", shortLabel: "Quét mã", icon: ScanBarcode, primary: true },
  { href: "/pickup", label: "Cần thu hôm nay", shortLabel: "Cần thu", icon: CalendarCheck2 },
  { href: "/products", label: "Theo dõi HSD", shortLabel: "Theo dõi HSD", icon: CalendarClock },
  { href: "/catalog", label: "Danh mục sản phẩm", shortLabel: "Danh mục SP", icon: Package },
  { href: "/pending", label: "Hàng chờ xử lý", shortLabel: "Hàng chờ", icon: ClipboardList },
  { href: "/suppliers", label: "Nhà cung cấp", shortLabel: "NCC", icon: Truck },
  { href: "/map", label: "Sơ đồ siêu thị 2D", shortLabel: "Sơ đồ 2D", icon: MapIcon },
  { href: "/admin", label: "Quản trị CRUD & Cột", shortLabel: "Quản trị Cột", icon: Wrench },
  { href: "/trash", label: "Thùng rác", shortLabel: "Thùng rác", icon: Trash2 },
  { href: "/settings", label: "Cài đặt hệ thống", shortLabel: "Cài đặt", icon: Settings },
];

const MOBILE_PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { href: "/pickup", label: "Cần thu hôm nay", shortLabel: "Cần thu", icon: CalendarCheck2 },
  { href: "/scan", label: "Quét mã", shortLabel: "Quét mã", icon: ScanBarcode, primary: true },
  { href: "/products", label: "Theo dõi HSD", shortLabel: "Theo dõi HSD", icon: CalendarClock },
];

const MOBILE_MORE_NAV: NavItem[] = [
  { href: "/catalog", label: "Danh mục sản phẩm", shortLabel: "Danh mục SP", icon: Package },
  { href: "/pending", label: "Hàng chờ xử lý", shortLabel: "Hàng chờ", icon: ClipboardList },
  { href: "/suppliers", label: "Nhà cung cấp", shortLabel: "NCC", icon: Truck },
  { href: "/map", label: "Sơ đồ siêu thị 2D", shortLabel: "Sơ đồ 2D", icon: MapIcon },
  { href: "/admin", label: "Quản trị CRUD & Cột", shortLabel: "Quản trị Cột", icon: Wrench },
  { href: "/trash", label: "Thùng rác", shortLabel: "Thùng rác", icon: Trash2 },
  { href: "/settings", label: "Cài đặt hệ thống", shortLabel: "Cài đặt", icon: Settings },
];

function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function FujiMartLogo({ branchName, compact = false }: { branchName: string; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="w-10 h-10 rounded-xl bg-[#3B261A] border border-[#5A3E2D] flex items-center justify-center shrink-0 shadow-inner">
        <span className="text-sm font-black tracking-tight">
          <span className="text-[#5CC438]">F</span>
          <span className="text-[#F58220]">M</span>
        </span>
      </div>
      <div className="min-w-0">
        <div className={cn("font-black tracking-tight leading-none", compact ? "text-base" : "text-lg")}>
          <span className="text-[#5CC438]">FUJI</span>
          <span className="text-[#F58220]">MART</span>
        </div>
        <div className="text-xs text-[#E6D5C3]/85 truncate mt-0.5 font-medium">
          {branchName || "Khu Đông – Mát"}
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { settings, isOnline } = useSettings();
  const [moreOpenPath, setMoreOpenPath] = useState<string | null>(null);
  const [trashCount, setTrashCount] = useState<number>(0);
  const moreOpen = moreOpenPath === pathname;

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadTrashCount = async () => {
      try {
        const res = await fetch("/api/trash", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { totalCount?: number };
        if (active && typeof data.totalCount === "number") {
          setTrashCount(data.totalCount);
        }
      } catch {
        // Ignore network errors when offline
      }
    };

    void loadTrashCount();
    const onTrashUpdated = () => {
      void loadTrashCount();
    };
    window.addEventListener("fuji-trash-updated", onTrashUpdated);
    return () => {
      active = false;
      window.removeEventListener("fuji-trash-updated", onTrashUpdated);
    };
  }, [pathname]);

  const closeMore = () => setMoreOpenPath(null);
  const toggleMore = () =>
    setMoreOpenPath((cur) => (cur === pathname ? null : pathname));

  const moreActive = MOBILE_MORE_NAV.some((item) => isRouteActive(pathname, item.href));

  const extra = (settings.extra ?? {}) as Record<string, unknown>;
  const customBgImage =
    typeof extra.customBgImage === "string" && extra.customBgImage.trim()
      ? extra.customBgImage.trim()
      : "/images/fujimart-bg.jpg";
  const bgFit =
    extra.bgFit === "contain" || extra.bgFit === "fill" || extra.bgFit === "repeat"
      ? extra.bgFit
      : "cover";
  const bgPosition =
    extra.bgPosition === "top" ||
    extra.bgPosition === "bottom" ||
    extra.bgPosition === "left" ||
    extra.bgPosition === "right"
      ? extra.bgPosition
      : "center";

  const bgSizeCss =
    bgFit === "fill"
      ? "100% 100%"
      : bgFit === "repeat"
      ? "auto"
      : bgFit;
  const bgRepeatCss = bgFit === "repeat" ? "repeat" : "no-repeat";

  return (
    <div className="relative min-h-screen text-[#FDF6EC] flex flex-col md:flex-row">
      {/* Lớp hình nền FujiMart / ảnh tùy chỉnh hiển thị ở z-0 trên nền gỗ trầm */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      >
        <div
          className="absolute inset-0 transition-[opacity,filter] duration-200"
          style={{
            backgroundImage: `url("${customBgImage}")`,
            backgroundSize: bgSizeCss,
            backgroundPosition: bgPosition,
            backgroundRepeat: bgRepeatCss,
            opacity: "var(--fuji-bg-opacity, 0.25)",
            filter: "blur(var(--fuji-bg-blur, 6px))",
            transform: bgFit === "cover" ? "scale(1.06)" : "none",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#231710]/55 via-[#2E1F16]/40 to-[#231710]/70" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-72 md:flex-col md:fixed md:inset-y-0 bg-[#2C1D14]/95 backdrop-blur-md border-r border-[#4B3426] text-[#FDF6EC] z-30 shadow-2xl">
        <div className="h-20 flex items-center justify-between px-5 border-b border-[#4B3426]">
          <Link href="/" className="min-w-0">
            <FujiMartLogo branchName={settings.branchName} />
          </Link>
        </div>

        {!isOnline && (
          <div className="mx-3 mt-3 px-3.5 py-2.5 rounded-xl bg-red-600/90 text-white text-xs font-bold flex items-center gap-2 shadow">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Đang Ngoại tuyến (Offline)</span>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);

            if (item.primary) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3.5 rounded-2xl text-sm font-bold transition-all duration-150 active:scale-95 shadow-md",
                    active
                      ? "bg-gradient-to-r from-[#F58220] to-[#DE6E12] text-white ring-2 ring-[#FFD2A6]"
                      : "bg-gradient-to-r from-[#F58220] to-[#DE6E12] text-white hover:brightness-105"
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all duration-150 active:scale-[0.98]",
                  active
                    ? "bg-[#4DA32F] text-white shadow-md"
                    : "text-[#FDF6EC]/85 hover:bg-[#3B281C] hover:text-[#FDF6EC]"
                )}
              >
                <Icon
                  className={cn(
                    "w-5 h-5 shrink-0",
                    active ? "text-white" : "text-[#F58220]/90"
                  )}
                />
                <span className="truncate flex-1">{item.label}</span>
                {item.href === "/trash" && trashCount > 0 && (
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[11px] font-black shrink-0",
                      active
                        ? "bg-white text-[#3E8724]"
                        : "bg-[#F58220] text-white"
                    )}
                  >
                    {trashCount > 99 ? "99+" : trashCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#4B3426] text-xs text-[#E6D5C3]/75 flex items-center justify-between gap-2">
          <span className="truncate font-medium">{settings.storeName}</span>
          <span
            className={cn(
              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0",
              isOnline
                ? "bg-[#4DA32F]/20 text-[#7CE058] border border-[#4DA32F]/40"
                : "bg-red-600 text-white"
            )}
          >
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 h-16 bg-[#2C1D14]/95 backdrop-blur-md border-b border-[#4B3426] px-4 flex items-center justify-between gap-3 text-[#FDF6EC] shadow-lg">
        <Link href="/" className="min-w-0">
          <FujiMartLogo branchName={settings.branchName} compact />
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold shadow">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline</span>
            </span>
          )}
          <Link
            href="/settings"
            className={cn(
              "p-2.5 rounded-xl border transition-colors",
              isRouteActive(pathname, "/settings")
                ? "bg-[#4DA32F] border-[#5CC438] text-white"
                : "bg-[#3B281C] border-[#5A3E2D] text-[#FDF6EC]"
            )}
            aria-label="Cài đặt hệ thống"
          >
            <Settings className="w-5 h-5" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 md:pl-72 pb-24 md:pb-10 min-w-0">
        <div className="max-w-7xl mx-auto p-4 md:p-6 lg:p-8">{children}</div>
      </main>

      {/* Mobile More Drawer */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex flex-col justify-end">
          <button
            type="button"
            aria-label="Đóng menu"
            onClick={closeMore}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs rounded-none"
          />
          <div className="relative bg-[#2C1D14] border-t-2 border-[#5A3E2D] rounded-t-3xl p-4 pb-24 text-[#FDF6EC] shadow-2xl max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between px-2 pb-3 mb-3 border-b border-[#4B3426]">
              <div>
                <div className="font-bold text-base">Menu chức năng khác</div>
                <div className="text-xs text-[#E6D5C3]/80">{settings.storeName}</div>
              </div>
              <button
                type="button"
                onClick={closeMore}
                className="p-2.5 rounded-xl bg-[#3B281C] text-[#FDF6EC] hover:bg-[#4B3324]"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {MOBILE_MORE_NAV.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeMore}
                    className={cn(
                      "flex items-center justify-between px-4 py-3.5 rounded-2xl font-semibold text-base transition-all active:scale-[0.98]",
                      active
                        ? "bg-[#4DA32F] text-white shadow"
                        : "bg-[#3B281C] text-[#FDF6EC] hover:bg-[#4A3123]"
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-5 h-5 text-[#F58220] shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.href === "/trash" && trashCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#F58220] text-white text-[11px] font-black shrink-0">
                          {trashCount > 99 ? "99+" : trashCount}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-5 h-5 opacity-70" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (5 big buttons) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#2C1D14]/98 backdrop-blur-md border-t border-[#4B3426] grid grid-cols-5 h-20 px-1 shadow-[0_-6px_24px_rgba(0,0,0,0.35)]">
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);

          if (item.primary) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center gap-1 -mt-5"
              >
                <div
                  className={cn(
                    "w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br from-[#F58220] to-[#DE6E12] text-white shadow-[0_6px_18px_rgba(245,130,32,0.55)] border-4 border-[#2C1D14] transition-transform active:scale-90",
                    active && "ring-2 ring-[#FFD2A6]"
                  )}
                >
                  <Icon className="w-7 h-7" />
                </div>
                <span className="text-[11px] font-bold text-[#F58220]">
                  {item.shortLabel}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors",
                active ? "text-[#5CC438]" : "text-[#E6D5C3]/80"
              )}
            >
              <div
                className={cn(
                  "p-2 rounded-xl",
                  active && "bg-[#4DA32F]/25 text-[#5CC438]"
                )}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </Link>
          );
        })}

        {/* 5th Button: More Drawer */}
        <button
          type="button"
          onClick={toggleMore}
          className={cn(
            "flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors rounded-none",
            moreOpen || moreActive ? "text-[#5CC438]" : "text-[#E6D5C3]/80"
          )}
        >
          <div
            className={cn(
              "p-2 rounded-xl",
              (moreOpen || moreActive) && "bg-[#4DA32F]/25 text-[#5CC438]"
            )}
          >
            {moreOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </div>
          <span>Menu thêm</span>
        </button>
      </nav>
    </div>
  );
}
