"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArchiveRestore,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  RefreshCw,
  X,
  ZoomIn,
} from "lucide-react";
import { FloorMapPreviewModal } from "@/components/map/FloorMapPreviewModal";
import type { FloorMapDto } from "@/components/scan/types";
import { useSettings } from "@/components/settings/SettingsContext";
import { FujiPageLoader } from "@/components/ui/FujiLoading";
import {
  calcAlertDateInfo,
  cn,
  daysUntilExpiry,
  formatDate,
  getExpiryBadge,
  resolvePullDaysBefore,
  type PullRuleItem,
} from "@/lib/utils";

interface PickupBatch {
  id: string;
  mfgDate?: string | null;
  expDate: string;
  quantity: number;
  status?: string;
  handlingRuleId?: string | null;
  handlingRule?: { id: string; name: string; color: string } | null;
}

interface PickupProduct {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string | null;
  imageData?: string | null;
  supplierName: string | null;
  supplier: {
    id: string;
    name: string;
    pullDaysBefore?: number | null;
    alertDaysBefore: number;
    supportsReturn: boolean;
  } | null;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
  defaultHandlingRule: { id: string; name: string; color: string } | null;
  mapZoneId?: string | null;
  mapZoneIds?: unknown;
  batches: PickupBatch[];
}

interface UrgentEntry {
  product: PickupProduct;
  batch: PickupBatch;
  daysLeft: number;
  effectiveAlertDays: number;
  alertInfo: ReturnType<typeof calcAlertDateInfo>;
  zoneIds: string[];
}

interface ZoneGroup {
  zoneId: string;
  label: string;
  color: string;
  entries: UrgentEntry[];
}

type ViewMode = "BY_ZONE" | "BY_URGENCY";
type UrgencyTab = "MUST_PULL" | "IN_ALERT" | "ALL";

function getProductZoneIds(p: PickupProduct): string[] {
  const list = Array.isArray(p.mapZoneIds)
    ? p.mapZoneIds.map((x) => String(x)).filter(Boolean)
    : [];
  if (p.mapZoneId && !list.includes(p.mapZoneId)) {
    list.unshift(p.mapZoneId);
  }
  return list;
}

export default function PickupPage() {
  const { settings, showToast } = useSettings();
  const [products, setProducts] = useState<PickupProduct[]>([]);
  const [floorMap, setFloorMap] = useState<FloorMapDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [handledCount, setHandledCount] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>("BY_ZONE");
  const [urgencyTab, setUrgencyTab] = useState<UrgencyTab>("ALL");

  const [zoomedImage, setZoomedImage] = useState<{ src: string; title: string } | null>(null);
  const [mapPreview, setMapPreview] = useState<{
    zoneIds: string[];
    product?: { barcode: string; name?: string | null; imageData?: string | null };
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, mRes] = await Promise.all([
        fetch("/api/products?hasActiveBatches=true", { cache: "no-store" }),
        fetch("/api/floor-map", { cache: "no-store" }),
      ]);
      const [pData, mData] = await Promise.all([pRes.json(), mRes.json()]);
      if (pRes.ok) setProducts(pData.items ?? []);
      if (mRes.ok) setFloorMap(mData.map ?? null);
    } catch {
      showToast("Không thể tải danh sách Cần thu hôm nay", undefined, { isError: true });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const blocks = useMemo(() => floorMap?.blocks ?? [], [floorMap]);
  const blockMap = useMemo(() => {
    const map = new Map<string, { id: string; label: string; color: string; x: number; y: number }>();
    for (const b of blocks) map.set(b.id, b);
    return map;
  }, [blocks]);

  const pullRules = useMemo(
    () =>
      Array.isArray(settings.extra?.pullRules)
        ? (settings.extra.pullRules as PullRuleItem[])
        : null,
    [settings.extra]
  );

  const defaultPullDays = useMemo(
    () =>
      typeof settings.extra?.defaultPullDays === "number"
        ? settings.extra.defaultPullDays
        : 1,
    [settings.extra]
  );

  const urgentEntries = useMemo<UrgentEntry[]>(() => {
    const list: UrgentEntry[] = [];
    for (const p of products) {
      const effectiveAlertDays =
        p.supplier?.alertDaysBefore ?? p.alertDaysBefore ?? settings.defaultAlertDays;
      const zoneIds = getProductZoneIds(p);
      for (const b of p.batches ?? []) {
        if (b.status && b.status !== "ACTIVE") continue;
        if (b.quantity <= 0) continue;
        const daysLeft = daysUntilExpiry(b.expDate);
        const { days: pullDays } = resolvePullDaysBefore({
          mfgDate: b.mfgDate,
          expDate: b.expDate,
          productPullDays: p.pullDaysBefore,
          supplierPullDays: p.supplier?.pullDaysBefore,
          pullRules,
          defaultPullDays,
        });
        const alertInfo = calcAlertDateInfo(b.expDate, effectiveAlertDays, pullDays);
        if (alertInfo.mustPullNow || alertInfo.daysToAlert <= 0) {
          list.push({
            product: p,
            batch: b,
            daysLeft,
            effectiveAlertDays,
            alertInfo,
            zoneIds,
          });
        }
      }
    }
    return list.sort((a, b) => a.alertInfo.daysToPull - b.alertInfo.daysToPull);
  }, [products, settings.defaultAlertDays, pullRules, defaultPullDays]);

  const mustPullEntries = useMemo(
    () => urgentEntries.filter((e) => e.alertInfo.mustPullNow),
    [urgentEntries]
  );

  const inAlertEntries = useMemo(
    () => urgentEntries.filter((e) => !e.alertInfo.mustPullNow && e.alertInfo.daysToAlert <= 0),
    [urgentEntries]
  );

  const displayedEntries = useMemo(() => {
    if (urgencyTab === "MUST_PULL") return mustPullEntries;
    if (urgencyTab === "IN_ALERT") return inAlertEntries;
    return urgentEntries;
  }, [urgencyTab, mustPullEntries, inAlertEntries, urgentEntries]);

  const zoneGroups = useMemo<ZoneGroup[]>(() => {
    const groupsMap = new Map<string, ZoneGroup>();
    const unzonedKey = "__UNZONED__";

    for (const entry of displayedEntries) {
      const validZones = entry.zoneIds.filter((id) => blockMap.has(id));
      if (validZones.length === 0) {
        const cur = groupsMap.get(unzonedKey) ?? {
          zoneId: unzonedKey,
          label: "Chưa gắn vị trí",
          color: "#6B5344",
          entries: [],
        };
        cur.entries.push(entry);
        groupsMap.set(unzonedKey, cur);
      } else {
        for (const zId of validZones) {
          const blk = blockMap.get(zId)!;
          const cur = groupsMap.get(zId) ?? {
            zoneId: zId,
            label: blk.label,
            color: blk.color || "#F58220",
            entries: [],
          };
          cur.entries.push(entry);
          groupsMap.set(zId, cur);
        }
      }
    }

    const result: ZoneGroup[] = [];
    for (const b of blocks) {
      const g = groupsMap.get(b.id);
      if (g) {
        g.entries.sort((a, c) => a.alertInfo.daysToPull - c.alertInfo.daysToPull);
        result.push(g);
      }
    }
    const unzoned = groupsMap.get(unzonedKey);
    if (unzoned) {
      unzoned.entries.sort((a, c) => a.alertInfo.daysToPull - c.alertInfo.daysToPull);
      result.push(unzoned);
    }
    return result;
  }, [displayedEntries, blockMap, blocks]);

  const handlePull = async (entry: UrgentEntry) => {
    setBusyBatchId(entry.batch.id);
    try {
      const res = await fetch(`/api/batches/${entry.batch.id}/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: entry.batch.quantity }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Không thể thu hàng", undefined, { isError: true });
        return;
      }
      setHandledCount((c) => c + 1);
      showToast(
        `Đã thu ${entry.batch.quantity} SP ${entry.product.barcode} sang Hàng chờ xử lý`,
        data.auditLogId
      );
      await loadAll();
    } catch {
      showToast("Lỗi kết nối khi thu hàng", undefined, { isError: true });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleSoldOut = async (entry: UrgentEntry) => {
    setBusyBatchId(entry.batch.id);
    try {
      const res = await fetch(`/api/batches/${entry.batch.id}/sold-out`, {
        method: "PATCH",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Không thể báo bán hết", undefined, { isError: true });
        return;
      }
      setHandledCount((c) => c + 1);
      showToast(`Đã báo bán hết lô ${entry.product.barcode}`, data.auditLogId);
      await loadAll();
    } catch {
      showToast("Lỗi kết nối khi báo bán hết", undefined, { isError: true });
    } finally {
      setBusyBatchId(null);
    }
  };

  const totalRemaining = urgentEntries.length;
  const totalSession = totalRemaining + handledCount;
  const progressPct = totalSession > 0 ? Math.round((handledCount / totalSession) * 100) : 100;

  const renderEntryCard = (entry: UrgentEntry, currentZoneId?: string) => {
    const { product, batch, daysLeft, effectiveAlertDays, alertInfo, zoneIds } = entry;
    const badge = getExpiryBadge(daysLeft, effectiveAlertDays, alertInfo.pullDaysBefore);
    const rule = batch.handlingRule ?? product.defaultHandlingRule;
    const isBusy = busyBatchId === batch.id;
    const otherZones = zoneIds
      .filter((z) => z !== currentZoneId)
      .map((z) => blockMap.get(z)?.label)
      .filter(Boolean);

    return (
      <div
        key={`${currentZoneId ?? "flat"}-${batch.id}`}
        className="fuji-card p-4 space-y-3 border-l-4"
        style={{
          borderLeftColor: alertInfo.mustPullNow ? "#DC2626" : "#F58220",
        }}
      >
        <div className="flex items-start gap-3.5">
          {/* Large WebP Image */}
          <div className="shrink-0">
            {product.imageData ? (
              <button
                type="button"
                onClick={() =>
                  setZoomedImage({
                    src: product.imageData!,
                    title: `${product.barcode} — ${product.name?.trim() || "Chưa đặt tên"}`,
                  })
                }
                className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-[#E6D5C3] bg-[#FAF3E8] group block"
                title="Bấm phóng to ảnh"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.imageData}
                  alt={product.name || product.barcode}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute bottom-1 right-1 p-1 rounded-md bg-black/65 text-white">
                  <ZoomIn className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex flex-col items-center justify-center text-[#6B5344]/60 text-[11px] font-semibold">
                <Package className="w-7 h-7 mb-0.5" />
                <span>Chưa có ảnh</span>
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-xl sm:text-2xl font-black tracking-tight text-[#2A1A10] break-all leading-none">
                  {product.barcode}
                </div>
                <div className="text-sm sm:text-base font-bold text-[#6B5344] mt-1">
                  {product.name?.trim() ? product.name : "Chưa đặt tên"}
                </div>
              </div>

              <span
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-extrabold shrink-0",
                  alertInfo.mustPullNow
                    ? "bg-red-600 text-white"
                    : "bg-orange-100 text-orange-800 border border-orange-300"
                )}
              >
                {badge.label}
              </span>
            </div>

            {/* Highlighted Pull Date + HSD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs sm:text-sm">
              <div
                className={cn(
                  "px-2.5 py-1.5 rounded-xl border font-bold flex items-center justify-between gap-2",
                  alertInfo.mustPullNow
                    ? "bg-red-50 border-red-300 text-red-700"
                    : "bg-orange-50 border-orange-200 text-orange-900"
                )}
              >
                <span>Ngày thu khỏi quầy:</span>
                <strong className="font-black">{alertInfo.pullDateFormatted}</strong>
              </div>
              <div className="px-2.5 py-1.5 rounded-xl border border-[#E6D5C3] bg-[#FAF3E8] text-[#2A1A10] font-semibold flex items-center justify-between gap-2">
                <span>HSD (trước {alertInfo.pullDaysBefore}d):</span>
                <strong className="text-red-700 font-black">{formatDate(batch.expDate)}</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#2A1A10]">
              <span>
                SL tồn:{" "}
                <strong className="text-base font-black text-[#DE6E12]">
                  {batch.quantity}
                </strong>
              </span>
              <span className="text-[#6B5344]">
                Báo date từ: <strong>{alertInfo.alertDateFormatted}</strong>
              </span>
              {(product.supplier?.name || product.supplierName) && (
                <span className="text-[#6B5344]">
                  NCC: <strong>{product.supplier?.name ?? product.supplierName}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {rule ? (
                <span
                  className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: rule.color }}
                >
                  Phương án: {rule.name}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAF3E8] border border-[#E6D5C3] text-[#6B5344]">
                  Chưa gán phương án
                </span>
              )}

              {viewMode === "BY_URGENCY" && zoneIds.length > 0 && (
                zoneIds.map((zId) => {
                  const blk = blockMap.get(zId);
                  return (
                    <span
                      key={zId}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: blk?.color || "#F58220" }}
                    >
                      📍 {blk?.label || zId}
                    </span>
                  );
                })
              )}

              {viewMode === "BY_ZONE" && otherZones.length > 0 && (
                <span className="text-[11px] font-semibold text-[#6B5344]">
                  (Cũng đặt tại: {otherZones.join(", ")})
                </span>
              )}

              <button
                type="button"
                onClick={() =>
                  setMapPreview({
                    zoneIds,
                    product: {
                      barcode: product.barcode,
                      name: product.name,
                      imageData: product.imageData,
                    },
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#F58220]/50 bg-[#FAF3E8] hover:bg-[#FFF0DC] text-[#DE6E12] text-xs font-bold"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Xem sơ đồ</span>
              </button>
            </div>
          </div>
        </div>

        {/* Big Touch Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handlePull(entry)}
            className="fuji-btn-primary text-sm sm:text-base w-full"
          >
            <ArchiveRestore className="w-5 h-5" />
            <span>Thu hàng</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleSoldOut(entry)}
            className="fuji-btn-green text-sm sm:text-base w-full"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>Báo bán hết</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#FDF6EC] tracking-tight flex items-center gap-2">
            <CalendarCheck2 className="w-7 h-7 text-[#F58220]" />
            <span>Cần thu hôm nay</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#E6D5C3]/85 mt-0.5">
            Danh sách lô đã hết hạn hoặc đến hạn báo date — gom theo từng ô tủ/kệ trên sơ đồ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            <span>Làm mới</span>
          </button>
          <Link
            href="/pending"
            className="fuji-btn-green text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <span>Hàng chờ xử lý</span>
          </Link>
        </div>
      </div>

      {/* Progress Bar & View Toggle */}
      <div className="fuji-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-base sm:text-lg font-black text-[#2A1A10]">
              {totalRemaining === 0
                ? "Tuyệt vời! Không còn lô nào cần thu hôm nay"
                : `Còn ${totalRemaining} lô cần thu hôm nay`}
            </div>
            {handledCount > 0 && (
              <div className="text-xs font-semibold text-[#4DA32F]">
                Đã xử lý trong phiên này: {handledCount} lô ({progressPct}%)
              </div>
            )}
          </div>

          {/* View Mode Toggle */}
          <div className="inline-flex rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode("BY_ZONE")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer",
                viewMode === "BY_ZONE"
                  ? "bg-[#F58220] text-white shadow-xs"
                  : "text-[#6B5344] hover:text-[#2A1A10]"
              )}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Theo vị trí Sơ đồ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("BY_URGENCY")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer",
                viewMode === "BY_URGENCY"
                  ? "bg-[#3A261B] text-[#FDF6EC] shadow-xs"
                  : "text-[#6B5344] hover:text-[#2A1A10]"
              )}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Theo HSD gấp nhất</span>
            </button>
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div className="w-full h-3 rounded-full bg-[#EFE2D0] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-[#4DA32F] to-[#5CC438]"
            style={{ width: `${totalRemaining === 0 ? 100 : progressPct}%` }}
          />
        </div>

        {/* Big Shift-Staff Filter Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setUrgencyTab("MUST_PULL")}
            className={cn(
              "min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer",
              urgencyTab === "MUST_PULL"
                ? "bg-red-600 border-red-700 text-white shadow-md"
                : "bg-red-50 border-red-200 text-red-800 hover:bg-red-100"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black leading-tight">
                  Phải thu khỏi quầy hôm nay
                </div>
                <div
                  className={cn(
                    "text-[11px]",
                    urgencyTab === "MUST_PULL" ? "text-red-100" : "text-red-600"
                  )}
                >
                  Đến / quá ngày thu (khẩn cấp)
                </div>
              </div>
            </div>
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-black shrink-0",
                urgencyTab === "MUST_PULL"
                  ? "bg-white text-red-700"
                  : "bg-red-600 text-white"
              )}
            >
              {mustPullEntries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setUrgencyTab("IN_ALERT")}
            className={cn(
              "min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer",
              urgencyTab === "IN_ALERT"
                ? "bg-[#F58220] border-[#DE6E12] text-white shadow-md"
                : "bg-orange-50 border-orange-200 text-orange-900 hover:bg-orange-100"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black leading-tight">
                  Đang trong hạn xử lý / báo date
                </div>
                <div
                  className={cn(
                    "text-[11px]",
                    urgencyTab === "IN_ALERT" ? "text-orange-50" : "text-orange-700"
                  )}
                >
                  Tính từ ngày thu hàng đổ về
                </div>
              </div>
            </div>
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-black shrink-0",
                urgencyTab === "IN_ALERT"
                  ? "bg-white text-[#DE6E12]"
                  : "bg-[#F58220] text-white"
              )}
            >
              {inAlertEntries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setUrgencyTab("ALL")}
            className={cn(
              "min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left flex items-center justify-between gap-2 transition-all cursor-pointer",
              urgencyTab === "ALL"
                ? "bg-[#3A261B] border-[#2C1D14] text-[#FDF6EC] shadow-md"
                : "bg-[#FAF3E8] border-[#E6D5C3] text-[#2A1A10] hover:bg-[#EFE2D0]"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheck2 className="w-5 h-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black leading-tight">
                  Tất cả cần chú ý
                </div>
                <div
                  className={cn(
                    "text-[11px]",
                    urgencyTab === "ALL" ? "text-[#E6D5C3]" : "text-[#6B5344]"
                  )}
                >
                  Gộp cả 2 nhóm cần theo dõi
                </div>
              </div>
            </div>
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-xs font-black shrink-0",
                urgencyTab === "ALL"
                  ? "bg-[#F58220] text-white"
                  : "bg-[#3A261B] text-[#FDF6EC]"
              )}
            >
              {urgentEntries.length}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <FujiPageLoader message="Đang tải danh sách Cần thu hôm nay..." />
      ) : displayedEntries.length === 0 ? (
        <div className="fuji-card p-10 text-center space-y-2">
          <CheckCircle2 className="w-12 h-12 text-[#4DA32F] mx-auto" />
          <div className="text-lg font-black text-[#2A1A10]">
            {urgencyTab === "MUST_PULL"
              ? "Không có lô nào phải thu khỏi quầy hôm nay!"
              : urgencyTab === "IN_ALERT"
                ? "Không có lô nào đang trong hạn xử lý!"
                : "Đã sạch hàng cận date cần thu hôm nay!"}
          </div>
          <p className="text-xs sm:text-sm text-[#6B5344]">
            Tất cả lô đang bán trong mục này đều đang ở trạng thái an toàn.
          </p>
        </div>
      ) : viewMode === "BY_ZONE" ? (
        <div className="space-y-5">
          {zoneGroups.map((group) => (
            <section key={group.zoneId} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-4 h-4 rounded-full border-2 border-[#FDF6EC] shadow"
                    style={{ backgroundColor: group.color }}
                  />
                  <h2 className="text-lg font-black text-[#FDF6EC]">
                    📍 {group.label}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F58220] text-white text-xs font-extrabold">
                    {group.entries.length} lô
                  </span>
                </div>

                {group.zoneId !== "__UNZONED__" && (
                  <button
                    type="button"
                    onClick={() => setMapPreview({ zoneIds: [group.zoneId] })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#3A261B] border border-[#593D2D] text-[#FDF6EC] text-xs font-bold hover:bg-[#4A3123]"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#F58220]" />
                    <span>Xem vị trí ô này</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {group.entries.map((entry) => renderEntryCard(entry, group.zoneId))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {displayedEntries.map((entry) => renderEntryCard(entry))}
        </div>
      )}

      {/* 2D Map Preview Modal */}
      {mapPreview && (
        <FloorMapPreviewModal
          highlightZoneIds={mapPreview.zoneIds}
          product={mapPreview.product}
          floorMap={floorMap}
          onClose={() => setMapPreview(null)}
        />
      )}

      {/* Image Zoom Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedImage.src}
            alt={zoomedImage.title}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
