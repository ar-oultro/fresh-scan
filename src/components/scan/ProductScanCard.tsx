"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Plus,
} from "lucide-react";
import {
  calcAlertDateInfo,
  cn,
  daysUntilExpiry,
  formatDate,
  formatDateTime,
  getExpiryBadge,
} from "@/lib/utils";
import type {
  BatchDto,
  CustomFieldDto,
  HandlingRuleDto,
  ProductScanDto,
} from "./types";

interface ProductScanCardProps {
  product: ProductScanDto;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  coldRoomMode: boolean;
  onRefresh: () => Promise<void>;
}

export function ProductScanCard({
  product,
  customFields,
  handlingRules,
  coldRoomMode,
  onRefresh,
}: ProductScanCardProps) {
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [pullTarget, setPullTarget] = useState<BatchDto | null>(null);
  const [pullQty, setPullQty] = useState(1);
  const [pullNote, setPullNote] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expDate, setExpDate] = useState("");
  const [qty, setQty] = useState(1);
  const [ruleId, setRuleId] = useState(product.defaultHandlingRuleId ?? "");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId("add");
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          mfgDate: mfgDate || null,
          expDate,
          quantity: qty,
          handlingRuleId: ruleId || null,
        }),
      });
      if (res.ok) {
        setShowAddBatch(false);
        setMfgDate("");
        setExpDate("");
        setQty(1);
        await onRefresh();
        showToast("Đã nhập thêm lô mới");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSoldOut = async (batch: BatchDto) => {
    setBusyId(batch.id);
    try {
      const res = await fetch(`/api/batches/${batch.id}/sold-out`, {
        method: "PATCH",
      });
      if (res.ok) {
        await onRefresh();
        showToast("Đã báo bán hết lô");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPull = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pullTarget) return;
    setBusyId(pullTarget.id);
    try {
      const res = await fetch(`/api/batches/${pullTarget.id}/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantity: pullQty,
          note: pullNote || null,
        }),
      });
      if (res.ok) {
        setPullTarget(null);
        setPullNote("");
        await onRefresh();
        showToast("Đã chuyển sang Hàng chờ xử lý");
      }
    } finally {
      setBusyId(null);
    }
  };

  const totalQty = product.batches.reduce((sum, b) => sum + b.quantity, 0);
  const effectiveAlertDays = product.supplier?.alertDaysBefore ?? product.alertDaysBefore;

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3 rounded-xl bg-emerald-600 text-white text-sm font-medium text-center shadow-sm">
          {toast}
        </div>
      )}

      {/* Product Header & Core Info (Barcode First!) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-semibold">
              <span>MÃ VẠCH:</span>
              <span>{product.barcode}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-2">{product.name}</h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
              <span>Mã nội bộ: <strong className="text-slate-700">{product.internalCode || "—"}</strong></span>
              <span>Báo date trước: <strong className="text-slate-700">{effectiveAlertDays} ngày</strong></span>
              <span>Tổng tồn: <strong className="text-sky-700">{totalQty}</strong></span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddBatch((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold px-4 transition-colors",
              coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
            )}
          >
            <Plus className="w-5 h-5" />
            <span>Nhập thêm lô</span>
          </button>
        </div>

        {/* Metadata + Dynamic Custom Fields */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Phương án xử lý</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {product.defaultHandlingRule?.name || "Chưa gán"}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Nhà cung cấp</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {product.supplier?.name || product.supplierName || "—"}
            </div>
            {product.supplier && (
              <div className="mt-1">
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[11px] font-semibold",
                    product.supplier.supportsReturn
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  )}
                >
                  {product.supplier.supportsReturn ? "Có hỗ trợ hàng" : "Không hỗ trợ hàng"}
                </span>
              </div>
            )}
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Thời gian nhập</div>
            <div className="font-medium text-slate-700 mt-0.5">{formatDateTime(product.createdAt)}</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Thời gian sửa</div>
            <div className="font-medium text-slate-700 mt-0.5">{formatDateTime(product.updatedAt)}</div>
          </div>

          {customFields.map((cf) => (
            <div key={cf.id} className="bg-sky-50/60 rounded-xl p-2.5 border border-sky-100">
              <div className="text-sky-700/80">{cf.label}</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {String(product.customData?.[cf.key] ?? "—")}
              </div>
            </div>
          ))}
        </div>

        {/* Inline Add Batch Form */}
        {showAddBatch && (
          <form
            onSubmit={handleAddBatch}
            className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-3"
          >
            <div className="font-semibold text-sm text-sky-900">Nhập thêm lô mới</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-600">NSX</span>
                <input
                  type="date"
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">HSD *</span>
                <input
                  required
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Số lượng *</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-600">Phương án xử lý</span>
                <select
                  value={ruleId}
                  onChange={(e) => setRuleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="">Theo mặc định SP</option>
                  {handlingRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddBatch(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-white"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={busyId === "add"}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
              >
                {busyId === "add" ? "Đang lưu..." : "Lưu lô hàng"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* FEFO Batch List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">
            Danh sách Lô đang bán ({product.batches.length}) — Sắp xếp FEFO
          </h3>
        </div>

        {product.batches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Hiện không có lô hàng nào đang tồn. Bấm <strong>Nhập thêm lô</strong> để bổ sung.
          </div>
        ) : (
          product.batches.map((batch, index) => {
            const daysLeft = daysUntilExpiry(batch.expDate);
            const badge = getExpiryBadge(daysLeft, effectiveAlertDays);
            const alertInfo = calcAlertDateInfo(batch.expDate, effectiveAlertDays);
            const isFefoTop = index === 0;
            const rule = batch.handlingRule ?? product.defaultHandlingRule;

            return (
              <div
                key={batch.id}
                className={cn(
                  "bg-white rounded-2xl border p-4 space-y-3",
                  isFefoTop
                    ? "border-amber-400 ring-2 ring-amber-100"
                    : "border-slate-200"
                )}
              >
                {isFefoTop && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>FEFO — Ưu tiên bán / xử lý trước</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-lg font-bold text-slate-900">
                      HSD: {formatDate(batch.expDate)}
                    </div>
                    <div
                      className={cn(
                        "text-xs font-semibold mt-0.5",
                        alertInfo.urgent ? "text-red-600" : "text-sky-700"
                      )}
                    >
                      Ngày cần báo date: {alertInfo.alertDateFormatted} ({alertInfo.statusText})
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-3 mt-0.5">
                      <span>NSX: {formatDate(batch.mfgDate)}</span>
                      <span>
                        SL: <strong className="text-slate-900 text-sm">{batch.quantity}</strong>
                      </span>
                      {rule && (
                        <span>
                          Phương án:{" "}
                          <strong style={{ color: rule.color }}>{rule.name}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={cn("px-3 py-1 rounded-full text-xs font-bold", badge.className)}>
                    {badge.label}
                  </span>
                </div>

                {/* 1-tap Action Buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busyId === batch.id}
                    onClick={() => handleSoldOut(batch)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition-colors",
                      coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm"
                    )}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Báo bán hết</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === batch.id}
                    onClick={() => {
                      setPullTarget(batch);
                      setPullQty(batch.quantity);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold transition-colors",
                      coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm"
                    )}
                  >
                    <ArchiveRestore className="w-4 h-4" />
                    <span>Thu hàng</span>
                  </button>
                </div>

                {/* Inline Pull Confirmation */}
                {pullTarget?.id === batch.id && (
                  <form
                    onSubmit={handleConfirmPull}
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-amber-900">
                      Chuyển sang Hàng chờ xử lý
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="number"
                        min={1}
                        max={batch.quantity}
                        value={pullQty}
                        onChange={(e) => setPullQty(Number(e.target.value))}
                        className="rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-sm"
                        placeholder="Số lượng thu"
                      />
                      <input
                        type="text"
                        value={pullNote}
                        onChange={(e) => setPullNote(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-sm"
                        placeholder="Ghi chú (VD: Trả NCC, cận date 3 ngày...)"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPullTarget(null)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600"
                      >
                        Huỷ
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === batch.id}
                        className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        Xác nhận Thu hàng
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
