"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, MapPin, Package, X, ZoomIn } from "lucide-react";
import type { FloorMapBlockDto, FloorMapDto } from "@/components/scan/types";
import { cn } from "@/lib/utils";

export interface FloorMapPreviewProduct {
  barcode: string;
  name?: string | null;
  imageData?: string | null;
}

export interface FloorMapPreviewModalProps {
  highlightZoneIds: string[];
  product?: FloorMapPreviewProduct;
  floorMap?: FloorMapDto | null;
  onClose: () => void;
}

export function FloorMapPreviewModal({
  highlightZoneIds,
  product,
  floorMap: initialFloorMap,
  onClose,
}: FloorMapPreviewModalProps) {
  const [fetchedMap, setFetchedMap] = useState<FloorMapDto | null>(null);
  const [fetchedError, setFetchedError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(!initialFloorMap);
  const [zoomedImg, setZoomedImg] = useState(false);

  const mapData = initialFloorMap ?? fetchedMap;
  const loading = !initialFloorMap && fetching;
  const error = initialFloorMap ? null : fetchedError;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomedImg) setZoomedImg(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, zoomedImg]);

  useEffect(() => {
    if (initialFloorMap) return;
    let active = true;
    fetch("/api/floor-map", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không thể tải sơ đồ 2D");
        if (active) {
          setFetchedMap(data.map ?? null);
          setFetchedError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setFetchedError(
            err instanceof Error ? err.message : "Không thể tải sơ đồ 2D"
          );
        }
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [initialFloorMap]);

  const highlightSet = useMemo(
    () => new Set(highlightZoneIds.filter(Boolean)),
    [highlightZoneIds]
  );

  const blocks: FloorMapBlockDto[] = useMemo(
    () => (Array.isArray(mapData?.blocks) ? mapData.blocks : []),
    [mapData]
  );

  const highlightedBlocks = useMemo(
    () => blocks.filter((b) => highlightSet.has(b.id)),
    [blocks, highlightSet]
  );

  const mapWidth = mapData?.width || 1000;
  const mapHeight = mapData?.height || 620;
  const highlightQuery = highlightZoneIds.filter(Boolean).join(",");

  return (
    <div
      className="fixed inset-0 z-50 bg-[#140B06]/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fuji-card w-full max-w-4xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Product Info + Highlighted Zone Badges */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6D5C3]">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            {product && (
              <div className="shrink-0">
                {product.imageData ? (
                  <button
                    type="button"
                    onClick={() => setZoomedImg(true)}
                    className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-[#E6D5C3] bg-[#FAF3E8] group"
                    title="Bấm để phóng to ảnh"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={product.imageData}
                      alt={product.name || product.barcode}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <span className="absolute bottom-1 right-1 p-1 rounded-md bg-black/65 text-white">
                      <ZoomIn className="w-3 h-3" />
                    </span>
                  </button>
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex items-center justify-center text-[#6B5344]">
                    <Package className="w-7 h-7 opacity-60" />
                  </div>
                )}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              {product ? (
                <>
                  <div className="font-mono text-xl sm:text-2xl font-black tracking-tight text-[#2A1A10] break-all leading-tight">
                    {product.barcode}
                  </div>
                  <div className="text-sm sm:text-base font-bold text-[#6B5344] truncate">
                    {product.name?.trim() ? product.name : "Chưa đặt tên"}
                  </div>
                </>
              ) : (
                <div className="text-lg font-black text-[#2A1A10] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#F58220]" />
                  <span>{mapData?.name || "Vị trí trên Sơ đồ 2D"}</span>
                </div>
              )}

              {/* Zone Name Badges */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {highlightedBlocks.length > 0 ? (
                  highlightedBlocks.map((blk) => (
                    <span
                      key={blk.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-xs ring-2 ring-amber-300"
                      style={{ backgroundColor: blk.color || "#F58220" }}
                    >
                      <span>📍</span>
                      <span>{blk.label}</span>
                    </span>
                  ))
                ) : highlightZoneIds.length > 0 ? (
                  highlightZoneIds.map((id) => (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#F58220] text-white"
                    >
                      <span>📍</span>
                      <span>{id}</span>
                    </span>
                  ))
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAF3E8] text-[#6B5344] border border-[#E6D5C3]">
                    Chưa gắn vị trí trên sơ đồ
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#FAF3E8] hover:bg-[#EFE2D0] text-[#2A1A10] border border-[#E6D5C3] shrink-0"
            aria-label="Đóng sơ đồ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Map Canvas */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5344]">
            <span className="font-semibold">
              {mapData?.name || "Sơ đồ siêu thị"} — Các ô chứa sản phẩm đang nhấp nháy nổi bật 📍
            </span>
            {highlightQuery && (
              <Link
                href={`/map?highlight=${encodeURIComponent(highlightQuery)}`}
                className="inline-flex items-center gap-1 font-bold text-[#DE6E12] hover:underline"
              >
                <span>Mở trang Sơ đồ 2D</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>

          {loading ? (
            <div className="h-64 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] flex flex-col items-center justify-center gap-2 text-sm text-[#6B5344]">
              <Loader2 className="w-6 h-6 animate-spin text-[#F58220]" />
              <span>Đang tải sơ đồ 2D...</span>
            </div>
          ) : error ? (
            <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-center text-sm text-red-700">
              {error}
            </div>
          ) : blocks.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#FAF3E8] border border-dashed border-[#D9C3AC] text-center text-sm text-[#6B5344]">
              Chưa có ô tủ/kệ nào trên sơ đồ 2D. Hãy vào mục <strong>Sơ đồ siêu thị 2D</strong> để thiết kế.
            </div>
          ) : (
            <div
              className="relative w-full overflow-hidden rounded-2xl border-2 border-[#D9C3AC] bg-[#FAF3E8] shadow-inner"
              style={{
                aspectRatio: `${mapWidth} / ${mapHeight}`,
                backgroundImage:
                  "radial-gradient(#D9C3AC 1.2px, transparent 1.2px)",
                backgroundSize: "18px 18px",
              }}
            >
              {blocks.map((blk) => {
                const isTarget = highlightSet.has(blk.id);
                const leftPct = (blk.x / mapWidth) * 100;
                const topPct = (blk.y / mapHeight) * 100;
                const wPct = (blk.w / mapWidth) * 100;
                const hPct = (blk.h / mapHeight) * 100;

                return (
                  <div
                    key={blk.id}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${wPct}%`,
                      height: `${hPct}%`,
                      backgroundColor: blk.color,
                      color: blk.textColor || "#ffffff",
                    }}
                    className={cn(
                      "absolute rounded-xl flex flex-col items-center justify-center p-1 text-center font-bold shadow-sm transition-all overflow-hidden",
                      isTarget
                        ? "animate-pulse ring-4 ring-amber-400 ring-offset-2 ring-offset-[#FAF3E8] z-20 scale-[1.03] shadow-xl"
                        : highlightSet.size > 0
                          ? "opacity-45"
                          : "opacity-90"
                    )}
                    title={blk.label}
                  >
                    {isTarget && (
                      <span className="text-sm sm:text-base leading-none mb-0.5 drop-shadow">
                        📍
                      </span>
                    )}
                    <span className="text-[10px] sm:text-xs md:text-sm leading-tight line-clamp-2 break-words">
                      {blk.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="fuji-btn-wood text-sm px-5 py-2.5 min-h-[44px]"
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Zoomed Product Photo Overlay */}
      {zoomedImg && product?.imageData && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomedImg(false)}
        >
          <button
            type="button"
            onClick={() => setZoomedImg(false)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.imageData}
            alt={product.name || product.barcode}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
