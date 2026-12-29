"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArchiveRestore,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  X,
  ZoomIn,
} from "lucide-react";
import { FloorMapPreviewModal } from "@/components/map/FloorMapPreviewModal";
import type { FloorMapDto } from "@/components/scan/types";
import { useSettings } from "@/components/settings/SettingsContext";
import { cn, daysUntilExpiry, formatDate, getExpiryBadge } from "@/lib/utils";

interface PickupBatch {
  id: string;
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
  supplier: { id: string; name: string; alertDaysBefore: number; supportsReturn: boolean } | null;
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
  zoneIds: string[];
}

interface ZoneGroup {
  zoneId: string;
  label: string;
  color: string;
  entries: UrgentEntry[];
}

type ViewMode = "BY_ZONE" | "BY_URGENCY";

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
        if (daysLeft <= effectiveAlertDays) {
          list.push({
            product: p,
            batch: b,
            daysLeft,
            effectiveAlertDays,
            zoneIds,
          });
        }
      }
    }
    return list.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [products, settings.defaultAlertDays]);

  const zoneGroups = useMemo<ZoneGroup[]>(() => {
    const groupsMap = new Map<string, ZoneGroup>();
    const unzonedKey = "__UNZONED__";

    for (const entry of urgentEntries) {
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
        g.entries.sort((a, c) => a.daysLeft - c.daysLeft);
        result.push(g);
      }
    }
    const unzoned = groupsMap.get(unzonedKey);
    if (unzoned) {
      unzoned.entries.sort((a, c) => a.daysLeft - c.daysLeft);
      result.push(unzoned);
    }
    return result;
  }, [urgentEntries, blockMap, blocks]);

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
    const { product, batch, daysLeft, effectiveAlertDays, zoneIds } = entry;
    const badge = getExpiryBadge(daysLeft, effectiveAlertDays);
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
          borderLeftColor: daysLeft <= 0 ? "#DC2626" : "#F58220",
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
                  daysLeft <= 0
                    ? "bg-red-600 text-white"
                    : "bg-orange-100 text-orange-800 border border-orange-300"
                )}
              >
                {badge.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#2A1A10]">
              <span>
                HSD: <strong className="text-red-700">{formatDate(batch.expDate)}</strong>
              </span>
              <span>
                SL tồn:{" "}
                <strong className="text-base font-black text-[#DE6E12]">
                  {batch.quantity}
                </strong>
              </span>
              {(product.supplier?.name || product.supplierName) && (
                <span className="text-[#6B5344]">
                  NCC: <strong>{product.supplier?.name ?? product.supplierName}</strong>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {rule && (
                <span
                  className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: rule.color }}
                >
                  {rule.name}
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
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="fuji-card p-10 text-center text-[#6B5344]">
          <Loader2 className="w-7 h-7 animate-spin text-[#F58220] mx-auto mb-2" />
          <div className="text-sm font-semibold">Đang kiểm tra các lô cần thu...</div>
        </div>
      ) : urgentEntries.length === 0 ? (
        <div className="fuji-card p-10 text-center space-y-2">
          <CheckCircle2 className="w-12 h-12 text-[#4DA32F] mx-auto" />
          <div className="text-lg font-black text-[#2A1A10]">
            Đã sạch hàng cận date cần thu hôm nay!
          </div>
          <p className="text-xs sm:text-sm text-[#6B5344]">
            Tất cả lô đang bán đều còn trong ngưỡng an toàn.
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
          {urgentEntries.map((entry) => renderEntryCard(entry))}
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
