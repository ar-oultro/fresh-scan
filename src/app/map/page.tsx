"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Plus, Save, Trash2 } from "lucide-react";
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

const COLOR_PRESETS = [
  "#0284c7", // Tủ đông (Xanh dương)
  "#059669", // Tủ mát (Xanh lá)
  "#f59e0b", // Kệ cận date (Vàng cam)
  "#dc2626", // Khu xử lý (Đỏ)
  "#7c3aed", // Kệ đặc biệt (Tím)
  "#475569", // Quầy / Lối đi (Xám)
];

const snap = (v: number) => Math.max(0, Math.round(v / 10) * 10);

export default function FloorMapPage() {
  const [mapName, setMapName] = useState("Mặt bằng khu Đông – Mát");
  const [blocks, setBlocks] = useState<MapBlock[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const dragRef = useRef<{
    mode: "move" | "resize";
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/floor-map")
      .then((r) => r.json())
      .then((d) => {
        if (d.map) {
          setMapName(d.map.name);
          setBlocks(Array.isArray(d.map.blocks) ? d.map.blocks : []);
        }
      })
      .catch(() => {});
  }, []);

  const selected = blocks.find((b) => b.id === selectedId) ?? null;

  const addBlock = (color = "#0284c7") => {
    const newBlock: MapBlock = {
      id: `blk_${Date.now()}`,
      label: `Ô tủ ${blocks.length + 1}`,
      x: 40 + (blocks.length % 5) * 30,
      y: 40 + (blocks.length % 5) * 30,
      w: 150,
      h: 90,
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
        setToast("Đã lưu sơ đồ 2D!");
        setTimeout(() => setToast(null), 2500);
      }
    } finally {
      setSaving(false);
    }
  };

  const onPointerDownBlock = (
    e: React.PointerEvent,
    block: MapBlock,
    mode: "move" | "resize"
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedId(block.id);
    dragRef.current = {
      mode,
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
        return {
          ...b,
          w: Math.max(50, snap(drag.origW + dx)),
          h: Math.max(40, snap(drag.origH + dy)),
        };
      })
    );
  };

  const onPointerUpCanvas = () => {
    dragRef.current = null;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            value={mapName}
            onChange={(e) => setMapName(e.target.value)}
            className="text-xl font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => addBlock()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm ô mới</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Đang lưu..." : "Lưu sơ đồ"}</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold text-center">
          {toast}
        </div>
      )}

      {/* Selected Block Inspector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-3">
        {selected ? (
          <>
            <input
              value={selected.label}
              onChange={(e) => updateSelected({ label: e.target.value })}
              placeholder="Nhãn hiển thị trên ô..."
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-medium w-48"
            />
            <div className="flex items-center gap-1.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateSelected({ color: c })}
                  className={cn(
                    "w-6 h-6 rounded-full border-2",
                    selected.color === c ? "border-slate-900 scale-110" : "border-white"
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={selected.color}
                onChange={(e) => updateSelected({ color: e.target.value })}
                className="w-7 h-7 rounded border border-slate-200 p-0.5 cursor-pointer"
                title="Chọn màu nền tuỳ ý"
              />
              <input
                type="color"
                value={selected.textColor}
                onChange={(e) => updateSelected({ textColor: e.target.value })}
                className="w-7 h-7 rounded border border-slate-200 p-0.5 cursor-pointer"
                title="Chọn màu chữ"
              />
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={duplicateSelected}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Nhân bản</span>
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xoá ô</span>
              </button>
            </div>
          </>
        ) : (
          <div className="text-xs text-slate-500">
            Bấm vào một ô trên sơ đồ để đổi chữ/màu, kéo để di chuyển, hoặc kéo góc dưới-phải để đổi kích thước.
          </div>
        )}
      </div>

      {/* 2D Interactive Canvas */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-auto p-3">
        <div
          onPointerMove={onPointerMoveCanvas}
          onPointerUp={onPointerUpCanvas}
          onClick={() => setSelectedId(null)}
          className="relative select-none rounded-xl border border-dashed border-slate-300"
          style={{
            width: 1000,
            height: 620,
            backgroundImage:
              "radial-gradient(#cbd5e1 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        >
          {blocks.map((b) => {
            const isSel = b.id === selectedId;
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
                  "absolute rounded-xl shadow-sm flex items-center justify-center p-2 text-center font-semibold text-sm cursor-move touch-none",
                  isSel && "ring-4 ring-slate-900/30 z-10"
                )}
              >
                <span className="pointer-events-none leading-tight break-words">
                  {b.label}
                </span>

                {/* Resize Handle */}
                <div
                  onPointerDown={(e) => onPointerDownBlock(e, b, "resize")}
                  className="absolute right-1 bottom-1 w-4 h-4 rounded-sm bg-white/80 hover:bg-white cursor-se-resize shadow"
                  title="Kéo để đổi kích thước"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
