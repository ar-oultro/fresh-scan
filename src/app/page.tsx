"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  Download,
  Flame,
  History,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  ShieldCheck,
  ShieldX,
  TrendingDown,
  TrendingUp,
  Truck,
} from "lucide-react";
import { PushBellButton } from "@/components/notifications/PushBellButton";
import { useSettings } from "@/components/settings/SettingsContext";
import { FujiPageLoader } from "@/components/ui/FujiLoading";
import { cn, formatDate, formatDateTime, getExpiryBadge } from "@/lib/utils";

type DashboardRange = "today" | "7d" | "30d";

interface FloorMapBlock {
  id: string;
  label: string;
  color: string;
}

interface DashboardData {
  range: DashboardRange;
  summary: {
    expiredCount: number;
    needPickupTodayCount: number;
    nearExpiryBatchesCount: number;
    totalNeedActionQty: number;
    pendingOpenCount: number;
    soldOutQtyInRange: number;
    pulledQtyInRange: number;
    sellThroughRate: number | null;
    unreadNotifications: number;
  };
  nearestBatches: {
    id: string;
    productId: string;
    barcode: string;
    productName: string | null;
    imageData: string | null;
    mapZoneIds: string[];
    supplierName: string | null;
    internalCode: string | null;
    expDate: string;
    daysLeft: number;
    pullDate: string;
    daysToPull: number;
    pullDaysBefore: number;
    alertDate: string;
    alertDaysBefore: number;
    quantity: number;
    ruleName: string;
    ruleColor: string;
  }[];
  topSlowProducts: {
    barcode: string;
    name: string;
    imageData: string | null;
    incidents: number;
    pulledQty: number;
  }[];
  topFastProducts: {
    barcode: string;
    name: string;
    imageData: string | null;
    soldBatches: number;
    soldQty: number;
  }[];
  bySupplier: {
    supplierId: string;
    code: string | null;
    name: string;
    supportsReturn: boolean;
    activeBatches: number;
    nearExpiryBatches: number;
    soldQtyInRange: number;
    pulledQtyInRange: number;
    sellThroughRate: number | null;
  }[];
  byHandlingRule: {
    name: string;
    color: string;
    itemCount: number;
    totalQty: number;
  }[];
  recentAuditLogs: {
    id: string;
    action: string;
    summary: string;
    undone: boolean;
    createdAt: string;
  }[];
  notifications: {
    id: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }[];
}

const RANGE_OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: "today", label: "Hôm nay" },
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
];

const UNDOABLE_ACTIONS = new Set([
  "BATCH_SOLD_OUT",
  "BATCH_PULL",
  "PENDING_UPDATE",
]);

const ACTION_LABELS: Record<string, { label: string; badgeClass: string }> = {
  BATCH_SOLD_OUT: {
    label: "Bán hết lô",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  BATCH_PULL: {
    label: "Thu hồi lô",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  PENDING_UPDATE: {
    label: "Cập nhật hàng chờ",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  BATCH_CREATE: {
    label: "Nhập lô mới",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200",
  },
  BATCH_MERGE: {
    label: "Gộp lô",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
  },
};

function ProductThumb({
  src,
  alt,
  sizeClass = "w-11 h-11",
}: {
  src: string | null;
  alt: string;
  sizeClass?: string;
}) {
  if (src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={alt}
        className={cn(
          sizeClass,
          "rounded-xl object-cover border border-[#E6D5C3] bg-[#FAF3E8] shrink-0"
        )}
      />
    );
  }
  return (
    <div
      className={cn(
        sizeClass,
        "rounded-xl border border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex items-center justify-center text-[#6B5344]/60 shrink-0"
      )}
    >
      <Package className="w-5 h-5" />
    </div>
  );
}

export default function DashboardPage() {
  const { settings, showToast } = useSettings();
  const [range, setRange] = useState<DashboardRange>("7d");
  const [data, setData] = useState<DashboardData | null>(null);
  const [mapBlocks, setMapBlocks] = useState<FloorMapBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async (targetRange: DashboardRange) => {
    try {
      const [dashRes, mapRes] = await Promise.all([
        fetch(`/api/dashboard?range=${targetRange}`, { cache: "no-store" }),
        fetch("/api/floor-map").catch(() => null),
      ]);
      const json = (await dashRes.json()) as DashboardData & { error?: string };
      if (!dashRes.ok) {
        setError(json.error || "Không thể tải dữ liệu Dashboard");
      } else {
        setError(null);
        setData(json);
      }

      if (mapRes && mapRes.ok) {
        const mapJson = (await mapRes.json().catch(() => null)) as {
          map?: { blocks?: FloorMapBlock[] };
        } | null;
        if (Array.isArray(mapJson?.map?.blocks)) {
          setMapBlocks(mapJson.map.blocks);
        }
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      void fetchDashboard(range);
    });
    return () => {
      active = false;
    };
  }, [fetchDashboard, range]);

  const zoneMap = useMemo(() => {
    const m = new Map<string, FloorMapBlock>();
    for (const blk of mapBlocks) {
      m.set(blk.id, blk);
    }
    return m;
  }, [mapBlocks]);

  const rangeLabel = useMemo(
    () => RANGE_OPTIONS.find((r) => r.value === range)?.label ?? "7 ngày",
    [range]
  );

  const handleSelectRange = (next: DashboardRange) => {
    if (next === range) return;
    setLoading(true);
    setRange(next);
  };

  const handleRunExpiryCheck = async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/push/check-expiry", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        expiringCount?: number;
        alertsCreated?: number;
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error || "Không thể kiểm tra cảnh báo HSD", undefined, {
          isError: true,
        });
      } else {
        showToast(
          `Đã kiểm tra date: ${json.expiringCount ?? 0} lô cận date, tạo ${json.alertsCreated ?? 0} thông báo mới`
        );
      }
      await fetchDashboard(range);
    } catch {
      showToast("Lỗi kết nối khi kiểm tra date", undefined, { isError: true });
    } finally {
      setChecking(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      await fetchDashboard(range);
      showToast("Đã đánh dấu tất cả thông báo là đã đọc");
    } catch {
      showToast("Không thể cập nhật thông báo", undefined, { isError: true });
    }
  };

  const handleUndoLog = async (logId: string) => {
    setUndoingId(logId);
    try {
      const res = await fetch(`/api/audit-logs/${logId}/undo`, {
        method: "POST",
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!res.ok) {
        showToast(json.error || "Không thể hoàn tác thao tác này", undefined, {
          isError: true,
        });
        return;
      }
      showToast("Đã hoàn tác thao tác thành công!");
      await fetchDashboard(range);
    } catch {
      showToast("Lỗi kết nối khi hoàn tác", undefined, { isError: true });
    } finally {
      setUndoingId(null);
    }
  };

  const handleExportReport = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const s1 = XLSX.utils.json_to_sheet(
      data.nearestBatches.map((b) => ({
        "Mã vạch": b.barcode,
        "Tên SP": b.productName ?? "Chưa đặt tên",
        "Mã nội bộ": b.internalCode ?? "",
        "Nhà cung cấp": b.supplierName ?? "",
        "Vị trí Sơ đồ": b.mapZoneIds
          .map((id) => zoneMap.get(id)?.label ?? id)
          .join(", "),
        HSD: formatDate(b.expDate),
        "Ngày thu khỏi quầy": b.pullDate,
        "Ngày bắt đầu xử lý": b.alertDate,
        "Còn lại tới ngày thu": b.daysToPull,
        "Còn lại HSD (ngày)": b.daysLeft,
        "Số lượng": b.quantity,
        "Phương án xử lý": b.ruleName,
      }))
    );

    const s2 = XLSX.utils.json_to_sheet(
      data.bySupplier.map((s) => ({
        "Mã NCC": s.code ?? "",
        "Tên NCC": s.name,
        "Hỗ trợ đổi trả": s.supportsReturn ? "Có" : "Không",
        "Lô đang bán": s.activeBatches,
        "Lô cận date": s.nearExpiryBatches,
        [`Đã bán hết (${rangeLabel})`]: s.soldQtyInRange,
        [`Phải thu hồi (${rangeLabel})`]: s.pulledQtyInRange,
        "Tỷ lệ bán hết (%)":
          s.sellThroughRate !== null ? `${s.sellThroughRate}%` : "Chưa có dữ liệu",
      }))
    );

    const velocityRows = [
      ...data.topFastProducts.map((p, idx) => ({
        Nhóm: "Bán hết nhanh",
        Hạng: idx + 1,
        "Mã vạch": p.barcode,
        "Tên SP": p.name,
        "Số lần / số lô": p.soldBatches,
        "Tổng SL": p.soldQty,
      })),
      ...data.topSlowProducts.map((p, idx) => ({
        Nhóm: "Bán chậm / Thu hồi",
        Hạng: idx + 1,
        "Mã vạch": p.barcode,
        "Tên SP": p.name,
        "Số lần / số lô": p.incidents,
        "Tổng SL": p.pulledQty,
      })),
    ];
    const s3 = XLSX.utils.json_to_sheet(velocityRows);

    const s4 = XLSX.utils.json_to_sheet(
      data.byHandlingRule.map((r) => ({
        "Phương án xử lý": r.name,
        "Số lô/mục": r.itemCount,
        "Tổng số lượng": r.totalQty,
      }))
    );

    XLSX.utils.book_append_sheet(wb, s1, "Can_Date_FEFO");
    XLSX.utils.book_append_sheet(wb, s2, "Thong_Ke_NCC");
    XLSX.utils.book_append_sheet(wb, s3, "Suc_Ban_Nhanh_Cham");
    XLSX.utils.book_append_sheet(wb, s4, "Phuong_An_Xu_Ly");
    XLSX.writeFile(
      wb,
      `fujimart-bao-cao-${range}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    showToast("Đã xuất báo cáo Excel 4 sheet!");
  };

  const soldQty = data?.summary.soldOutQtyInRange ?? 0;
  const pulledQty = data?.summary.pulledQtyInRange ?? 0;
  const totalVelocity = soldQty + pulledQty;
  const soldPct =
    totalVelocity > 0 ? Math.round((soldQty / totalVelocity) * 1000) / 10 : 0;
  const pulledPct =
    totalVelocity > 0 ? Math.round((pulledQty / totalVelocity) * 1000) / 10 : 0;

  const maxRuleQty = useMemo(() => {
    if (!data?.byHandlingRule.length) return 1;
    return Math.max(1, ...data.byHandlingRule.map((r) => r.totalQty));
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header Dashboard */}
      <section className="rounded-3xl bg-[#2C1D14]/90 border border-[#4B3426] p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3A261B] border border-[#593D2D] text-xs font-bold text-[#FFD2A6]">
              <span className="w-2 h-2 rounded-full bg-[#5CC438]" />
              <span>{settings.storeName}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FDF6EC]">
              Xin chào! Tổng quan {settings.branchName}
            </h1>
            <p className="text-sm text-[#E6D5C3]/80">
              Theo dõi lô cận date FEFO, sức bán hàng hóa và hiệu quả từng Nhà cung cấp
            </p>
          </div>

          {/* Segmented Pill: Hôm nay | 7 ngày | 30 ngày */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Khoảng thời gian thống kê"
              className="inline-flex items-center p-1.5 rounded-2xl bg-[#1E130D] border border-[#593D2D] shadow-inner"
            >
              {RANGE_OPTIONS.map((opt) => {
                const active = range === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelectRange(opt.value)}
                    className={cn(
                      "px-4 sm:px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer",
                      active
                        ? "bg-gradient-to-r from-[#F58220] to-[#DE6E12] text-white shadow-md"
                        : "text-[#E6D5C3]/80 hover:text-white hover:bg-[#3A261B]"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Action Row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-[#4B3426]/80">
          <Link href="/scan" className="fuji-btn-primary">
            <ScanBarcode className="w-5 h-5" />
            <span>Quét mã ngay</span>
          </Link>

          <Link
            href="/pickup"
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl font-bold text-white bg-gradient-to-r from-[#DC2626] to-[#B91C1C] hover:brightness-110 shadow-lg transition-all active:scale-95"
          >
            <CalendarCheck2 className="w-5 h-5" />
            <span>Cần thu hôm nay</span>
            <span className="ml-0.5 px-2.5 py-0.5 rounded-full bg-white text-[#B91C1C] text-xs font-black">
              {data?.summary.needPickupTodayCount ?? 0}
            </span>
          </Link>

          <button
            type="button"
            disabled={checking}
            onClick={handleRunExpiryCheck}
            className="fuji-btn-wood"
          >
            <RefreshCw className={cn("w-4 h-4", checking && "animate-spin")} />
            <span>{checking ? "Đang kiểm tra..." : "Kiểm tra date"}</span>
          </button>

          <button
            type="button"
            disabled={!data}
            onClick={handleExportReport}
            className="fuji-btn-green"
          >
            <Download className="w-4 h-4" />
            <span>Xuất báo cáo Excel</span>
          </button>

          <div className="ml-auto">
            <PushBellButton />
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-2xl bg-red-950/80 border border-red-400/50 text-sm text-red-100 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <FujiPageLoader message="Đang tải tổng quan FujiMart..." />
      ) : (
      <>
      {/* 4 Large KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Hết hạn / Cần thu ngay */}
        <Link
          href="/pickup"
          className="fuji-card p-5 border-l-4 border-l-[#DC2626] hover:-translate-y-0.5 transition-transform group flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#DC2626]">
                Hết hạn / Cần thu ngay
              </div>
              <div className="text-3xl font-black text-[#2A1A10] mt-1">
                {loading && !data ? "—" : data?.summary.needPickupTodayCount ?? 0}
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-[#DC2626] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <AlertTriangle className="w-6 h-6" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6D5C3]">
            <span className="font-bold text-[#DC2626]">
              {data?.summary.expiredCount ?? 0} lô đã quá hạn
            </span>
            <span className="text-[#6B5344] font-semibold inline-flex items-center gap-1">
              SL xử lý: {data?.summary.totalNeedActionQty ?? 0}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </Link>

        {/* KPI 2: Sắp cận date (7 ngày) */}
        <Link
          href="/products"
          className="fuji-card p-5 border-l-4 border-l-[#F58220] hover:-translate-y-0.5 transition-transform group flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#DE6E12]">
                Sắp thu / Đang báo date
              </div>
              <div className="text-3xl font-black text-[#2A1A10] mt-1">
                {loading && !data ? "—" : data?.summary.nearExpiryBatchesCount ?? 0}
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#F58220] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CalendarClock className="w-6 h-6" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6D5C3]">
            <span className="text-[#6B5344] font-medium">Trong hạn xử lý hoặc ≤ 7d tới ngày thu</span>
            <span className="text-[#DE6E12] font-bold inline-flex items-center gap-1">
              Theo dõi HSD <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </Link>

        {/* KPI 3: Hàng chờ xử lý */}
        <Link
          href="/pending"
          className="fuji-card p-5 border-l-4 border-l-[#D97706] hover:-translate-y-0.5 transition-transform group flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#B45309]">
                Hàng chờ xử lý
              </div>
              <div className="text-3xl font-black text-[#2A1A10] mt-1">
                {loading && !data ? "—" : data?.summary.pendingOpenCount ?? 0}
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <ClipboardList className="w-6 h-6" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6D5C3]">
            <span className="text-[#6B5344] font-medium">Mục chưa giải quyết xong</span>
            <span className="text-[#B45309] font-bold inline-flex items-center gap-1">
              Mở Hàng chờ <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </Link>

        {/* KPI 4: Tỷ lệ bán hết (Sức bán) */}
        <Link
          href="/products"
          className="fuji-card p-5 border-l-4 border-l-[#4DA32F] hover:-translate-y-0.5 transition-transform group flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#3E8724]">
                Tỷ lệ bán hết ({rangeLabel})
              </div>
              <div className="text-3xl font-black text-[#2A1A10] mt-1">
                {loading && !data
                  ? "—"
                  : data?.summary.sellThroughRate !== null &&
                      data?.summary.sellThroughRate !== undefined
                    ? `${data.summary.sellThroughRate}%`
                    : "Chưa có"}
              </div>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-[#4DA32F] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-6 h-6" />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E6D5C3]">
            <span className="font-bold text-[#3E8724]">
              Đã bán {soldQty} / Thu hồi {pulledQty}
            </span>
            <span className="text-[#6B5344] font-semibold inline-flex items-center gap-1">
              Chi tiết <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </Link>
      </section>

      {/* Khối Sức bán & Hiệu quả hàng hóa */}
      <section className="fuji-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#2A1A10] flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#4DA32F]" />
              <span>Sức bán & Hiệu quả hàng hóa ({rangeLabel})</span>
            </h2>
            <p className="text-xs text-[#6B5344] mt-0.5">
              So sánh lượng hàng bán hết tự nhiên so với lượng phải thu hồi cận date
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#FAF3E8] border border-[#E6D5C3] text-xs font-bold text-[#2A1A10]">
            Tổng lưu chuyển: {totalVelocity} đơn vị
          </div>
        </div>

        {/* Comparison Bar */}
        <div className="fuji-card-soft p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-[#4DA32F]" />
              <span className="font-bold text-[#2A1A10]">Đã bán hết:</span>
              <span className="font-black text-[#3E8724]">
                {soldQty} ({soldPct}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-[#F58220]" />
              <span className="font-bold text-[#2A1A10]">Phải thu hồi:</span>
              <span className="font-black text-[#DC2626]">
                {pulledQty} ({pulledPct}%)
              </span>
            </div>
          </div>

          <div className="h-4 w-full rounded-full bg-[#E6D5C3] overflow-hidden flex">
            {totalVelocity > 0 ? (
              <>
                <div
                  className="h-full bg-[#4DA32F] transition-all duration-500"
                  style={{ width: `${soldPct}%` }}
                  title={`Đã bán hết: ${soldQty}`}
                />
                <div
                  className="h-full bg-gradient-to-r from-[#F58220] to-[#DC2626] transition-all duration-500"
                  style={{ width: `${pulledPct}%` }}
                  title={`Phải thu hồi: ${pulledQty}`}
                />
              </>
            ) : (
              <div className="h-full w-full bg-[#E6D5C3]" />
            )}
          </div>
        </div>

        {/* 2 Parallel Columns: Top Slow vs Top Fast */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Top Slow / High Pull */}
          <div className="rounded-2xl border border-red-200 bg-[#FFF8F5] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#991B1B] flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-[#DC2626]" />
                <span>Top bán chậm / Hay phải thu hồi</span>
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-red-100 text-[#B91C1C] text-[11px] font-bold">
                Cảnh báo giảm nhập
              </span>
            </div>

            {!data || data.topSlowProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B5344]">
                Không có mặt hàng nào phải thu hồi trong khoảng {rangeLabel.toLowerCase()}.
              </div>
            ) : (
              <div className="divide-y divide-[#F0DFD3]">
                {data.topSlowProducts.map((item, idx) => (
                  <div
                    key={item.barcode}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-red-100 text-[#B91C1C] text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <ProductThumb src={item.imageData} alt={item.name} />
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-black text-[#2A1A10] truncate">
                          {item.barcode}
                        </div>
                        <div className="text-xs text-[#6B5344] truncate">
                          {item.name} • {item.incidents} lần
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-red-100 border border-red-200 text-[#991B1B] text-xs font-black shrink-0">
                      Thu: {item.pulledQty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Fast / Sold Out */}
          <div className="rounded-2xl border border-emerald-200 bg-[#F6FCF4] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#2F6B1B] flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#4DA32F]" />
                <span>Top bán hết nhanh (Hàng chạy)</span>
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#2F6B1B] text-[11px] font-bold">
                Ưu tiên giữ tồn
              </span>
            </div>

            {!data || data.topFastProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#6B5344]">
                Chưa có lô báo bán hết trong khoảng {rangeLabel.toLowerCase()}.
              </div>
            ) : (
              <div className="divide-y divide-[#DFECDA]">
                {data.topFastProducts.map((item, idx) => (
                  <div
                    key={item.barcode}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#2F6B1B] text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <ProductThumb src={item.imageData} alt={item.name} />
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-black text-[#2A1A10] truncate">
                          {item.barcode}
                        </div>
                        <div className="text-xs text-[#6B5344] truncate">
                          {item.name} • {item.soldBatches} lô
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-100 border border-emerald-200 text-[#2F6B1B] text-xs font-black shrink-0">
                      Bán: {item.soldQty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Khối Thống kê theo từng Nhà cung cấp (NCC) */}
      <section className="fuji-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6D5C3] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-[#2A1A10] flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#F58220]" />
              <span>Thống kê theo từng Nhà cung cấp (NCC)</span>
            </h2>
            <p className="text-xs text-[#6B5344] mt-0.5">
              Ưu tiên hiển thị NCC có nhiều lô cận date / thu hồi lên đầu để kịp đổi trả
            </p>
          </div>
          <Link
            href="/suppliers"
            className="text-xs font-bold text-[#DE6E12] hover:underline inline-flex items-center gap-1"
          >
            <span>Quản lý NCC</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF3E8] text-xs font-bold text-[#6B5344] uppercase border-b border-[#E6D5C3]">
              <tr>
                <th className="px-4 py-3">Nhà cung cấp</th>
                <th className="px-4 py-3">Đổi trả</th>
                <th className="px-4 py-3 text-right">Đang bán</th>
                <th className="px-4 py-3 text-right">Cận date</th>
                <th className="px-4 py-3 text-right">Bán / Thu hồi ({rangeLabel})</th>
                <th className="px-4 py-3">Tỷ lệ bán hết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE3D5]">
              {loading && !data ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6B5344]">
                    Đang tải thống kê nhà cung cấp...
                  </td>
                </tr>
              ) : !data || data.bySupplier.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6B5344]">
                    Chưa có dữ liệu nhà cung cấp.
                  </td>
                </tr>
              ) : (
                data.bySupplier.map((sup) => (
                  <tr key={sup.supplierId} className="hover:bg-[#FAF3E8]/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {sup.code && (
                          <span className="px-2 py-0.5 rounded-lg bg-[#3A261B] text-[#FDF6EC] font-mono text-xs font-bold">
                            {sup.code}
                          </span>
                        )}
                        <span className="font-bold text-[#2A1A10]">{sup.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {sup.supportsReturn ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-[#2F6B1B] text-xs font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Có đổi trả</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 text-[#991B1B] border border-red-200 text-xs font-bold">
                          <ShieldX className="w-3.5 h-3.5" />
                          <span>Không đổi trả</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#2A1A10]">
                      {sup.activeBatches} lô
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-full text-xs font-black",
                          sup.nearExpiryBatches > 0
                            ? "bg-red-100 text-[#B91C1C]"
                            : "bg-emerald-50 text-[#3E8724]"
                        )}
                      >
                        {sup.nearExpiryBatches} lô
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      <span className="text-[#3E8724]">{sup.soldQtyInRange}</span>
                      <span className="text-[#6B5344] mx-1">/</span>
                      <span className="text-[#DC2626]">{sup.pulledQtyInRange}</span>
                    </td>
                    <td className="px-4 py-3">
                      {sup.sellThroughRate !== null ? (
                        <div className="flex items-center gap-2.5 min-w-[140px]">
                          <div className="flex-1 h-2.5 rounded-full bg-[#E6D5C3] overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full",
                                sup.sellThroughRate >= 70
                                  ? "bg-[#4DA32F]"
                                  : sup.sellThroughRate >= 40
                                    ? "bg-[#F58220]"
                                    : "bg-[#DC2626]"
                              )}
                              style={{ width: `${sup.sellThroughRate}%` }}
                            />
                          </div>
                          <span className="text-xs font-black text-[#2A1A10] w-11 text-right">
                            {sup.sellThroughRate}%
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[#6B5344]">Chưa phát sinh</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Main 2-Col Grid: FEFO Priority List + Handling Rules & Audit Undo & Notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left 2 Cols: Cần xử lý ưu tiên (FEFO) */}
        <section className="xl:col-span-2 fuji-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6D5C3] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-[#2A1A10]">
                Cần xử lý ưu tiên (FEFO — Top 15)
              </h2>
              <p className="text-xs text-[#6B5344] mt-0.5">
                Lô hàng đang bán có hạn sử dụng gần nhất cần kiểm tra kệ trước
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/pickup"
                className="text-xs font-bold text-[#DC2626] hover:underline"
              >
                Mở Cần thu
              </Link>
              <Link
                href="/products"
                className="text-xs font-bold text-[#DE6E12] hover:underline"
              >
                Xem tất cả
              </Link>
            </div>
          </div>

          <div className="divide-y divide-[#EFE3D5]">
            {loading && !data ? (
              <div className="p-8 text-center text-sm text-[#6B5344]">
                Đang tải danh sách FEFO...
              </div>
            ) : !data || data.nearestBatches.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B5344]">
                Chưa có lô hàng đang bán nào.
              </div>
            ) : (
              data.nearestBatches.map((b) => {
                const badge = getExpiryBadge(b.daysLeft, b.alertDaysBefore, b.pullDaysBefore);
                return (
                  <div
                    key={b.id}
                    className="p-4 hover:bg-[#FAF3E8]/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <ProductThumb
                        src={b.imageData}
                        alt={b.productName ?? b.barcode}
                        sizeClass="w-14 h-14"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base sm:text-lg font-black text-[#2A1A10] tracking-tight">
                            {b.barcode}
                          </span>
                          {b.internalCode && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FAF3E8] border border-[#E6D5C3] text-[11px] font-mono font-bold text-[#6B5344]">
                              {b.internalCode}
                            </span>
                          )}
                        </div>

                        <div className="text-sm font-semibold text-[#6B5344] truncate">
                          {b.productName?.trim() || "Chưa đặt tên"}
                          {b.supplierName ? ` • ${b.supplierName}` : ""}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-md font-extrabold border",
                              b.daysToPull <= 0
                                ? "bg-red-50 text-red-700 border-red-200"
                                : "bg-orange-50 text-orange-800 border-orange-200"
                            )}
                          >
                            Thu khỏi quầy: {b.pullDate}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#FAF3E8] border border-[#E6D5C3] text-[#6B5344] font-semibold">
                            Báo date: {b.alertDate}
                          </span>
                        </div>

                        {b.mapZoneIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {b.mapZoneIds.map((zoneId) => {
                              const blk = zoneMap.get(zoneId);
                              return (
                                <span
                                  key={zoneId}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-white shadow-xs"
                                  style={{ backgroundColor: blk?.color ?? "#593D2D" }}
                                >
                                  <MapPin className="w-3 h-3" />
                                  <span>{blk?.label ?? zoneId}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pl-[68px] sm:pl-0">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap",
                          badge.className
                        )}
                      >
                        HSD {formatDate(b.expDate)} • {badge.label}
                      </span>

                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#FAF3E8] border border-[#E6D5C3] text-xs font-black text-[#2A1A10]">
                          SL: {b.quantity}
                        </span>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white whitespace-nowrap"
                          style={{ backgroundColor: b.ruleColor }}
                        >
                          {b.ruleName}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Col: Handling Rules + Recent Audit Logs (with 1-tap Undo) + Notifications */}
        <div className="space-y-5">
          {/* Thống kê theo Phương án xử lý */}
          <section className="fuji-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#2A1A10]">
                Theo Phương án xử lý
              </h2>
              <Link
                href="/handling-rules"
                className="text-xs font-bold text-[#DE6E12] hover:underline"
              >
                Cấu hình
              </Link>
            </div>

            {!data || data.byHandlingRule.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#6B5344]">
                Hiện không có sản phẩm nào cần xử lý.
              </div>
            ) : (
              <div className="space-y-3">
                {data.byHandlingRule.map((r) => {
                  const pct = Math.max(
                    6,
                    Math.round((r.totalQty / maxRuleQty) * 100)
                  );
                  return (
                    <div
                      key={r.name}
                      className="fuji-card-soft p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-sm font-bold text-[#2A1A10] truncate">
                            {r.name}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-black text-[#2A1A10]">
                            {r.totalQty}
                          </span>
                          <span className="text-[11px] text-[#6B5344] ml-1">
                            ({r.itemCount} lô)
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E6D5C3] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: r.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Nhật ký hoạt động gần đây + Hoàn tác 1 chạm */}
          <section className="fuji-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#2A1A10] flex items-center gap-2">
                <History className="w-4 h-4 text-[#F58220]" />
                <span>Nhật ký gần đây</span>
              </h2>
              <span className="text-[11px] font-bold text-[#6B5344]">
                10 thao tác mới nhất
              </span>
            </div>

            {!data || data.recentAuditLogs.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#6B5344]">
                Chưa có nhật ký thao tác nào.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {data.recentAuditLogs.map((log) => {
                  const meta = ACTION_LABELS[log.action] ?? {
                    label: log.action,
                    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
                  };
                  const canUndo =
                    !log.undone && UNDOABLE_ACTIONS.has(log.action);

                  return (
                    <div
                      key={log.id}
                      className={cn(
                        "p-3 rounded-xl border text-xs space-y-2",
                        log.undone
                          ? "bg-[#FAF3E8]/60 border-[#E6D5C3] opacity-75"
                          : "bg-white border-[#E6D5C3]"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full border text-[10px] font-bold",
                            meta.badgeClass
                          )}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[10px] text-[#6B5344] shrink-0">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>

                      <div className="text-[#2A1A10] font-semibold leading-snug">
                        {log.summary}
                      </div>

                      <div className="flex items-center justify-end">
                        {log.undone ? (
                          <span className="text-[11px] font-bold text-[#6B5344] italic">
                            Đã hoàn tác
                          </span>
                        ) : canUndo ? (
                          <button
                            type="button"
                            disabled={undoingId === log.id}
                            onClick={() => void handleUndoLog(log.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F58220] hover:bg-[#DE6E12] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                          >
                            <RotateCcw
                              className={cn(
                                "w-3.5 h-3.5",
                                undoingId === log.id && "animate-spin"
                              )}
                            />
                            <span>
                              {undoingId === log.id ? "Đang hoàn tác..." : "Hoàn tác"}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Hộp thông báo đẩy */}
          <section className="fuji-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-[#2A1A10] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#F58220]" />
                <span>Thông báo cận date</span>
                {data && data.summary.unreadNotifications > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[11px] font-black">
                    {data.summary.unreadNotifications}
                  </span>
                )}
              </h2>
              {data && data.summary.unreadNotifications > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#DE6E12] hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Đọc hết</span>
                </button>
              )}
            </div>

            {!data || data.notifications.length === 0 ? (
              <div className="text-xs text-[#6B5344] py-5 text-center">
                Chưa có thông báo nào. Bấm <strong>Kiểm tra date</strong> để quét ngay.
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "p-3 rounded-xl border text-xs space-y-1",
                      n.isRead
                        ? "bg-white border-[#E6D5C3] text-[#6B5344]"
                        : "bg-orange-50 border-orange-200 text-[#2A1A10]"
                    )}
                  >
                    <div className="font-bold">{n.title}</div>
                    <div className="leading-relaxed">{n.body}</div>
                    <div className="text-[10px] opacity-75">
                      {formatDateTime(n.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
