"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Copy,
  Loader2,
  MapPin,
  Package,
  Plus,
  Save,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { useSettings } from "@/components/settings/SettingsContext";
import { cn } from "@/lib/utils";

interface MapBlock {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  textColor: string;
}

interface ProductSummary {
  id: string;
  barcode: string;
  name: string | null;
  imageData?: string | null;
  mapZoneId?: string | null;
  mapZoneIds?: unknown;
  batches?: { id: string; quantity: number }[];
}

const COLOR_PRESETS = [
  "#0284c7", // Tủ đông (Xanh dương)
  "#4DA32F", // Tủ mát (Xanh lá FujiMart)
  "#F58220", // Kệ cận date (Cam FujiMart)
  "#dc2626", // Khu xử lý (Đỏ)
  "#7c3aed", // Kệ đặc biệt (Tím)
  "#593D2D", // Quầy / Lối đi (Gỗ trầm)
];

type ResizeDir = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

const MIN_BLOCK_W = 50;
const MIN_BLOCK_H = 40;

const RESIZE_HANDLES: {
  dir: ResizeDir;
  className: string;
  title: string;
}[] = [
  { dir: "n", className: "top-0 left-2 right-2 h-2 -translate-y-1/2 cursor-ns-resize", title: "Kéo cạnh trên" },
  { dir: "s", className: "bottom-0 left-2 right-2 h-2 translate-y-1/2 cursor-ns-resize", title: "Kéo cạnh dưới" },
  { dir: "w", className: "left-0 top-2 bottom-2 w-2 -translate-x-1/2 cursor-ew-resize", title: "Kéo cạnh trái" },
  { dir: "e", className: "right-0 top-2 bottom-2 w-2 translate-x-1/2 cursor-ew-resize", title: "Kéo cạnh phải" },
  { dir: "nw", className: "-left-1 -top-1 w-3 h-3 rounded-sm bg-white/85 hover:bg-white cursor-nwse-resize shadow z-10", title: "Kéo góc trên-trái" },
  { dir: "ne", className: "-right-1 -top-1 w-3 h-3 rounded-sm bg-white/85 hover:bg-white cursor-nesw-resize shadow z-10", title: "Kéo góc trên-phải" },
  { dir: "sw", className: "-left-1 -bottom-1 w-3 h-3 rounded-sm bg-white/85 hover:bg-white cursor-nesw-resize shadow z-10", title: "Kéo góc dưới-trái" },
  { dir: "se", className: "-right-1 -bottom-1 w-3 h-3 rounded-sm bg-white/85 hover:bg-white cursor-nwse-resize shadow z-10", title: "Kéo góc dưới-phải" },
];

const snap = (v: number) => Math.max(0, Math.round(v / 10) * 10);

function getZoneIds(p: ProductSummary): string[] {
  const list = Array.isArray(p.mapZoneIds)
    ? p.mapZoneIds.map((x) => String(x)).filter(Boolean)
    : [];
  if (p.mapZoneId && !list.includes(p.mapZoneId)) {
    list.unshift(p.mapZoneId);
  }
  return list;
}

function FloorMapInner() {
  const searchParams = useSearchParams();
  const { showToast } = useSettings();

  const highlightIds = useMemo(() => {
    const raw = searchParams.get("highlight") ?? "";
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [searchParams]);

  const highlightSet = useMemo(() => new Set(highlightIds), [highlightIds]);

  const [mapName, setMapName] = useState("Mặt bằng khu Đông – Mát");
  const [blocks, setBlocks] = useState<MapBlock[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; title: string } | null>(null);

  const dragRef = useRef<{
    mode: "move" | "resize";
    dir?: ResizeDir;
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/floor-map", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/products", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([mData, pData]) => {
        if (!active) return;
        if (mData?.map) {
          setMapName(mData.map.name);
          const loadedBlocks: MapBlock[] = Array.isArray(mData.map.blocks)
            ? mData.map.blocks
            : [];
          setBlocks(loadedBlocks);
          if (highlightIds.length > 0) {
            const firstMatch = loadedBlocks.find((b) => highlightIds.includes(b.id));
            if (firstMatch) setSelectedId(firstMatch.id);
          }
        }
        if (Array.isArray(pData?.items)) {
          setProducts(pData.items);
        }
      })
      .catch(() => {
        if (active) showToast("Không thể tải dữ liệu Sơ đồ 2D", undefined, { isError: true });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [highlightIds, showToast]);

  const productsByZone = useMemo(() => {
    const map = new Map<string, ProductSummary[]>();
    for (const p of products) {
      for (const zId of getZoneIds(p)) {
        const list = map.get(zId) ?? [];
        list.push(p);
        map.set(zId, list);
      }
    }
    return map;
  }, [products]);

  const selected = blocks.find((b) => b.id === selectedId) ?? null;
  const selectedProducts = useMemo(
    () => (selectedId ? productsByZone.get(selectedId) ?? [] : []),
    [selectedId, productsByZone]
  );

  const addBlock = (color = "#4DA32F") => {
    const newBlock: MapBlock = {
      id: `blk_${Date.now()}`,
      label: `Ô tủ ${blocks.length + 1}`,
      x: 40 + (blocks.length % 5) * 30,
      y: 40 + (blocks.length % 5) * 30,
      w: 160,
      h: 95,
      color,
      textColor: "#ffffff",
    };
    setBlocks((prev) => [...prev, newBlock]);
    setSelectedId(newBlock.id);
  };

  const updateSelected = (patch: Partial<MapBlock>) => {
    if (!selectedId) return;
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedId ? { ...b, ...patch } : b))
    );
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const copy: MapBlock = {
      ...selected,
      id: `blk_${Date.now()}`,
      x: selected.x + 20,
      y: selected.y + 20,
      label: `${selected.label} (copy)`,
    };
    setBlocks((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setBlocks((prev) => prev.filter((b) => b.id !== selectedId));
    setSelectedId(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/floor-map", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: mapName, width: 1000, height: 620, blocks }),
      });
      if (res.ok) {
        showToast("Đã lưu Sơ đồ siêu thị 2D!");
      } else {
        showToast("Không thể lưu sơ đồ 2D", undefined, { isError: true });
      }
    } catch {
      showToast("Lỗi kết nối khi lưu sơ đồ", undefined, { isError: true });
    } finally {
      setSaving(false);
    }
  };

  const onPointerDownBlock = (
    e: React.PointerEvent,
    block: MapBlock,
    mode: "move" | "resize",
    dir?: ResizeDir
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedId(block.id);
    dragRef.current = {
      mode,
      dir,
      id: block.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: block.x,
      origY: block.y,
      origW: block.w,
      origH: block.h,
    };
  };

  const onPointerMoveCanvas = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== drag.id) return b;
        if (drag.mode === "move") {
          return { ...b, x: snap(drag.origX + dx), y: snap(drag.origY + dy) };
        }
        const dir = drag.dir ?? "se";
        let x = drag.origX;
        let y = drag.origY;
        let w = drag.origW;
        let h = drag.origH;

        if (dir.includes("e")) {
          w = Math.max(MIN_BLOCK_W, snap(drag.origW + dx));
        }
        if (dir.includes("s")) {
          h = Math.max(MIN_BLOCK_H, snap(drag.origH + dy));
        }
        if (dir.includes("w")) {
          const origRight = drag.origX + drag.origW;
          x = Math.min(origRight - MIN_BLOCK_W, snap(drag.origX + dx));
          w = origRight - x;
        }
        if (dir.includes("n")) {
          const origBottom = drag.origY + drag.origH;
          y = Math.min(origBottom - MIN_BLOCK_H, snap(drag.origY + dy));
          h = origBottom - y;
        }

        return { ...b, x, y, w, h };
      })
    );
  };

  const onPointerUpCanvas = () => {
    dragRef.current = null;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-[#3A261B] border border-[#593D2D] flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5 text-[#F58220]" />
          </div>
          <input
            value={mapName}
            onChange={(e) => setMapName(e.target.value)}
            className="text-xl sm:text-2xl font-black text-[#FDF6EC] bg-transparent border-b-2 border-transparent hover:border-[#593D2D] focus:border-[#F58220] focus:outline-none min-w-0 flex-1"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addBlock()}
            className="fuji-btn-wood text-xs sm:text-sm px-4 py-2.5 min-h-[42px]"
          >
            <Plus className="w-4 h-4 text-[#F58220]" />
            <span>Thêm ô mới</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="fuji-btn-primary text-xs sm:text-sm px-4 py-2.5 min-h-[42px]"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Đang lưu..." : "Lưu sơ đồ"}</span>
          </button>
        </div>
      </div>

      {highlightIds.length > 0 && (
        <div className="fuji-card-soft px-4 py-2.5 text-xs sm:text-sm font-bold text-[#2A1A10] flex items-center gap-2 border-[#F58220]">
          <span>📍</span>
          <span>
            Đang đánh dấu nhấp nháy {highlightIds.length} vị trí được chọn trên sơ đồ
          </span>
        </div>
      )}

      {/* Selected Block Inspector */}
      <div className="fuji-card p-3.5 flex flex-wrap items-center gap-3">
        {selected ? (
          <>
            <input
              value={selected.label}
              onChange={(e) => updateSelected({ label: e.target.value })}
              placeholder="Nhãn hiển thị trên ô..."
              className="fuji-input w-52 min-h-[40px] font-bold text-sm"
            />
            <div className="flex items-center gap-1.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateSelected({ color: c })}
                  className={cn(
                    "w-7 h-7 rounded-full border-2 cursor-pointer transition-transform",
                    selected.color === c
                      ? "border-[#2A1A10] scale-110"
                      : "border-white shadow-xs"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={selected.color}
                onChange={(e) => updateSelected({ color: e.target.value })}
                className="w-8 h-8 rounded-lg border border-[#D9C3AC] p-0.5 cursor-pointer bg-white"
                title="Chọn màu nền tuỳ ý"
              />
              <input
                type="color"
                value={selected.textColor}
                onChange={(e) => updateSelected({ textColor: e.target.value })}
                className="w-8 h-8 rounded-lg border border-[#D9C3AC] p-0.5 cursor-pointer bg-white"
                title="Chọn màu chữ"
              />
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={duplicateSelected}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E6D5C3] bg-[#FAF3E8] text-xs font-bold text-[#2A1A10] hover:bg-[#EFE2D0]"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Nhân bản</span>
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xoá ô</span>
              </button>
            </div>
          </>
        ) : (
          <div className="text-xs sm:text-sm text-[#6B5344] font-medium">
            Bấm vào một ô trên sơ đồ để sửa nhãn/màu, xem các sản phẩm đang đặt tại ô đó, kéo để di chuyển hoặc kéo các cạnh/góc để đổi kích thước.
          </div>
        )}
      </div>

      {/* Main Grid: 2D Canvas + Selected Zone Products */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className="xl:col-span-2 fuji-card overflow-auto p-3.5">
          {loading ? (
            <div className="h-96 flex items-center justify-center gap-2 text-sm text-[#6B5344]">
              <Loader2 className="w-6 h-6 animate-spin text-[#F58220]" />
              <span>Đang tải sơ đồ 2D...</span>
            </div>
          ) : (
            <div
              onPointerMove={onPointerMoveCanvas}
              onPointerUp={onPointerUpCanvas}
              onClick={() => setSelectedId(null)}
              className="relative select-none rounded-2xl border-2 border-dashed border-[#D9C3AC] bg-[#FAF3E8]"
              style={{
                width: 1000,
                height: 620,
                backgroundImage:
                  "radial-gradient(#D9C3AC 1.2px, transparent 1.2px)",
                backgroundSize: "20px 20px",
              }}
            >
              {blocks.map((b) => {
                const isSel = b.id === selectedId;
                const isHighlighted = highlightSet.has(b.id);
                const count = (productsByZone.get(b.id) ?? []).length;

                return (
                  <div
                    key={b.id}
                    onPointerDown={(e) => onPointerDownBlock(e, b, "move")}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      left: b.x,
                      top: b.y,
                      width: b.w,
                      height: b.h,
                      backgroundColor: b.color,
                      color: b.textColor,
                    }}
                    className={cn(
                      "absolute rounded-xl shadow-md flex flex-col items-center justify-center p-2 text-center font-bold text-sm cursor-move touch-none transition-shadow",
                      isHighlighted && "animate-pulse ring-4 ring-amber-400 z-20",
                      isSel && !isHighlighted && "ring-4 ring-[#2A1A10]/45 z-10"
                    )}
                  >
                    {/* Product Count Badge */}
                    {count > 0 && (
                      <span className="pointer-events-none absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-[#2C1D14] border-2 border-[#FFFBF5] text-[#FDF6EC] text-[11px] font-black shadow">
                        {count} SP
                      </span>
                    )}

                    {isHighlighted && (
                      <span className="text-base leading-none mb-0.5">📍</span>
                    )}

                    <span className="pointer-events-none leading-tight break-words line-clamp-2">
                      {b.label}
                    </span>

                    {/* 4-direction & corner resize handles */}
                    {RESIZE_HANDLES.map((handle) => (
                      <div
                        key={handle.dir}
                        onPointerDown={(e) =>
                          onPointerDownBlock(e, b, "resize", handle.dir)
                        }
                        className={cn("absolute", handle.className)}
                        title={handle.title}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Zone Products Panel */}
        <div className="fuji-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E6D5C3]">
            <div>
              <h2 className="font-black text-base text-[#2A1A10]">
                Sản phẩm đang đặt tại ô này
              </h2>
              <p className="text-xs text-[#6B5344]">
                {selected ? (
                  <>
                    Ô: <strong className="text-[#DE6E12]">{selected.label}</strong> ({selectedProducts.length} SP)
                  </>
                ) : (
                  "Chọn 1 ô trên sơ đồ để xem danh sách SP"
                )}
              </p>
            </div>
          </div>

          {!selected ? (
            <div className="py-10 text-center text-xs text-[#6B5344]">
              Bấm vào bất kỳ tủ/kệ nào trên sơ đồ để xem các sản phẩm đang gắn tại vị trí đó.
            </div>
          ) : selectedProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B5344]">
              Chưa có sản phẩm nào được gắn vào ô <strong>{selected.label}</strong>.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {selectedProducts.map((prod) => {
                const activeQty = (prod.batches ?? []).reduce(
                  (s, b) => s + b.quantity,
                  0
                );
                return (
                  <div
                    key={prod.id}
                    className="fuji-card-soft p-3 flex items-center gap-3"
                  >
                    {prod.imageData ? (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedImage({
                            src: prod.imageData!,
                            title: `${prod.barcode} — ${prod.name?.trim() || "Chưa đặt tên"}`,
                          })
                        }
                        className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#D9C3AC] bg-white shrink-0 group"
                        title="Bấm phóng to ảnh"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prod.imageData}
                          alt={prod.name || prod.barcode}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="absolute bottom-0.5 right-0.5 p-0.5 rounded bg-black/60 text-white">
                          <ZoomIn className="w-2.5 h-2.5" />
                        </span>
                      </button>
                    ) : (
                      <div className="w-12 h-12 rounded-xl border border-dashed border-[#D9C3AC] bg-white flex items-center justify-center text-[#6B5344]/50 shrink-0">
                        <Package className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-sm font-black text-[#2A1A10] truncate">
                        {prod.barcode}
                      </div>
                      <div className="text-xs font-semibold text-[#6B5344] truncate">
                        {prod.name?.trim() ? prod.name : "Chưa đặt tên"}
                      </div>
                    </div>

                    {activeQty > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#4DA32F]/15 text-[#3E8724] text-xs font-extrabold shrink-0">
                        Tồn: {activeQty}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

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

export default function FloorMapPage() {
  return (
    <Suspense
      fallback={
        <div className="fuji-card p-10 text-center text-sm text-[#6B5344]">
          Đang tải Sơ đồ siêu thị 2D...
        </div>
      }
    >
      <FloorMapInner />
    </Suspense>
  );
}
