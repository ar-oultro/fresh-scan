"use client";

import { useState } from "react";
import { CalendarClock, ChevronDown, ChevronUp, PlusCircle } from "lucide-react";
import { DynamicFieldInput, NumberStepper } from "@/components/fields/DynamicFieldInput";
import { calcExpFromMfg } from "@/lib/field-types";
import { enqueueOfflineAction } from "@/lib/offline-store";
import {
  calcPullDateInfo,
  cn,
  PULL_PRESET_OPTIONS,
  resolvePullDaysBefore,
} from "@/lib/utils";
import type {
  CustomFieldDto,
  FloorMapBlockDto,
  HandlingRuleDto,
  ProductScanDto,
  SupplierDto,
} from "./types";

interface QuickCreateProductFormProps {
  barcode: string;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  suppliers?: SupplierDto[];
  mapBlocks?: FloorMapBlockDto[];
  coldRoomMode?: boolean;
  onCreated: (product: ProductScanDto) => void;
  onQueueChanged?: () => Promise<void>;
}

export function QuickCreateProductForm({
  barcode,
  customFields,
  handlingRules,
  suppliers = [],
  mapBlocks = [],
  coldRoomMode = false,
  onCreated,
  onQueueChanged,
}: QuickCreateProductFormProps) {
  const [name, setName] = useState("");
  const [internalCode, setInternalCode] = useState("");
  const [imageData, setImageData] = useState<string>("");
  const [mapZoneIds, setMapZoneIds] = useState<string[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [pullDaysBefore, setPullDaysBefore] = useState<number>(1);
  const [alertDaysBefore, setAlertDaysBefore] = useState(7);
  const [defaultHandlingRuleId, setDefaultHandlingRuleId] = useState("");

  // Initial batch + MFG auto-calculator
  const [mfgDate, setMfgDate] = useState("");
  const [durationAmount, setDurationAmount] = useState(6);
  const [durationUnit, setDurationUnit] = useState<"days" | "months" | "years">("months");
  const [expDate, setExpDate] = useState("");
  const [quantity, setQuantity] = useState(1);

  const [showExtra, setShowExtra] = useState(false);
  const [customValues, setCustomValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineQueuedMsg, setOfflineQueuedMsg] = useState<string | null>(null);

  const inputSize = coldRoomMode ? "large" : "normal";
  const visibleCustomFields = customFields.filter(
    (cf) => cf.showOnScan && !cf.isSystem
  );

  const resolvedPull = resolvePullDaysBefore({
    mfgDate: mfgDate || null,
    expDate: expDate || null,
    productPullDays: pullDaysBefore,
  });
  const pullPreview = expDate ? calcPullDateInfo(expDate, resolvedPull.days) : null;

  const syncExpFromMfg = (
    nextMfg: string,
    nextAmount: number,
    nextUnit: "days" | "months" | "years"
  ) => {
    const computed = calcExpFromMfg(nextMfg, nextAmount, nextUnit);
    if (computed) {
      setExpDate(computed);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOfflineQueuedMsg(null);

    const payload = {
      barcode,
      name: name.trim() || null,
      internalCode: internalCode.trim() || null,
      imageData: imageData || null,
      mapZoneIds,
      supplierId: supplierId || null,
      supplierName: supplierName.trim() || null,
      pullDaysBefore,
      alertDaysBefore,
      defaultHandlingRuleId: defaultHandlingRuleId || null,
      customData: customValues,
      initialBatch: expDate
        ? { mfgDate: mfgDate || null, expDate, quantity }
        : undefined,
    };

    try {
      const res = await fetch("/api/products/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo sản phẩm");
        return;
      }
      onCreated(data.product);
    } catch {
      await enqueueOfflineAction({
        url: "/api/products/quick",
        method: "POST",
        body: payload,
        label: `Tạo nhanh SP ${barcode}`,
      });
      await onQueueChanged?.();
      setOfflineQueuedMsg(
        "Mất kết nối máy chủ: đã lưu sản phẩm mới vào hàng đợi Offline để tự đồng bộ."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border-2 border-orange-300 p-4 sm:p-5 space-y-4 shadow-sm"
    >
      {/* 1. Tiêu đề to rõ: Mã vạch */}
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-full">
          Sản phẩm mới — Quét nhanh
        </div>
        <div className="font-mono text-2xl sm:text-3xl font-black text-slate-900 mt-2 break-all">
          Mã vạch {barcode}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          Chỉ cần chọn HSD + Số lượng + nhóm thu hàng là lưu được ngay
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
          {error}
        </div>
      )}

      {offlineQueuedMsg && (
        <div className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs border border-amber-300 font-medium">
          {offlineQueuedMsg}
        </div>
      )}

      {/* 2. HSD + Số lượng (Stepper) lên đầu form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 rounded-2xl bg-orange-50/70 border border-orange-200">
        <label className="block space-y-1.5">
          <span className="text-xs font-extrabold uppercase tracking-wide text-orange-900">
            Hạn sử dụng (HSD)
          </span>
          <input
            type="date"
            value={expDate}
            onChange={(e) => setExpDate(e.target.value)}
            className={cn(
              "w-full rounded-xl border-2 border-orange-300 bg-white px-3 text-base font-bold text-slate-900 focus:outline-none focus:border-orange-500",
              coldRoomMode ? "py-3.5" : "py-2.5"
            )}
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800 block">
            Số lượng
          </span>
          <NumberStepper
            value={quantity}
            min={1}
            size={inputSize}
            onChange={setQuantity}
          />
        </div>
      </div>

      {/* 3. Quy tắc thu hàng khỏi quầy (1 chạm) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
            Quy tắc thu hàng khỏi quầy
          </span>
          <span className="text-[11px] text-slate-500">
            Lưu theo SP cho lần quét sau
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PULL_PRESET_OPTIONS.map((opt) => {
            const active = pullDaysBefore === opt.days;
            const compactHint =
              opt.days === 1
                ? "<30d"
                : opt.days === 2
                  ? "30–45d"
                  : opt.days === 3
                    ? ">45d"
                    : "dài ngày";
            return (
              <button
                key={opt.days}
                type="button"
                onClick={() => setPullDaysBefore(opt.days)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer",
                  active
                    ? "bg-orange-600 border-orange-600 text-white shadow-sm ring-2 ring-orange-200"
                    : "bg-white border-slate-300 text-slate-800 hover:bg-orange-50 hover:border-orange-300"
                )}
              >
                <div className="text-sm font-black leading-tight">
                  {opt.shortLabel} ({compactHint})
                </div>
                <div
                  className={cn(
                    "text-[11px] mt-0.5",
                    active ? "text-orange-100" : "text-slate-500"
                  )}
                >
                  {opt.hint}
                </div>
              </button>
            );
          })}
        </div>

        {pullPreview && (
          <div
            className={cn(
              "flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold",
              pullPreview.mustPullNow
                ? "bg-red-50 border-red-300 text-red-700"
                : "bg-orange-50 border-orange-300 text-orange-800"
            )}
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span>
              Ngày phải thu khỏi quầy: {pullPreview.pullDateFormatted} (-{resolvedPull.days} ngày
              {resolvedPull.source === "shelf_life" && resolvedPull.shelfLifeDays
                ? ` • vòng đời ${resolvedPull.shelfLifeDays}d`
                : ""}
              )
            </span>
          </div>
        )}
      </div>

      {/* Nút Lưu ngay ở luồng chính */}
      <button
        type="submit"
        disabled={saving}
        className={cn(
          "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-bold shadow-xs transition",
          coldRoomMode ? "py-4 text-base" : "py-3.5 text-sm"
        )}
      >
        <PlusCircle className="w-5 h-5" />
        <span>{saving ? "Đang lưu..." : "Lưu ngay"}</span>
      </button>

      {/* Thông tin bổ sung gọn gàng (mở rộng/thu gọn) */}
      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowExtra((v) => !v)}
          className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition"
        >
          <span>
            Thông tin bổ sung (Tên SP, NSX tính HSD, Ảnh WebP, Vị trí 2D, NCC...)
          </span>
          {showExtra ? (
            <ChevronUp className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0" />
          )}
        </button>

        {showExtra && (
          <div className="mt-3 space-y-4">
            {/* NSX + tự tính HSD */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-xs font-bold text-slate-700">
                Tính HSD tự động từ NSX
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-600">NSX</span>
                  <input
                    type="date"
                    value={mfgDate}
                    onChange={(e) => {
                      const nextMfg = e.target.value;
                      setMfgDate(nextMfg);
                      syncExpFromMfg(nextMfg, durationAmount, durationUnit);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs text-slate-600">Thời hạn từ NSX</span>
                  <NumberStepper
                    value={durationAmount}
                    min={0}
                    size={inputSize}
                    onChange={(n) => {
                      setDurationAmount(n);
                      syncExpFromMfg(mfgDate, n, durationUnit);
                    }}
                  />
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-600">Đơn vị</span>
                  <select
                    value={durationUnit}
                    onChange={(e) => {
                      const nextUnit = e.target.value as "days" | "months" | "years";
                      setDurationUnit(nextUnit);
                      syncExpFromMfg(mfgDate, durationAmount, nextUnit);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm h-12"
                  >
                    <option value="days">Ngày</option>
                    <option value="months">Tháng</option>
                    <option value="years">Năm</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">
                  Tên sản phẩm (không bắt buộc)
                </span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: Sữa tươi TH True Milk 1L (bỏ trống nếu chưa đặt tên)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </label>

              {/* WebP Product Photo */}
              <div className="space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">
                  Ảnh sản phẩm (tự nén WebP)
                </span>
                <DynamicFieldInput
                  field={{ key: "imageData", fieldType: "IMAGE", label: "Ảnh sản phẩm" }}
                  value={imageData}
                  onChange={(v) => setImageData(typeof v === "string" ? v : "")}
                  size={inputSize}
                />
              </div>

              {/* 2D Map Zones */}
              {mapBlocks.length > 0 && (
                <div className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">
                    Vị trí trên Sơ đồ 2D (chọn nhiều tủ/kệ)
                  </span>
                  <DynamicFieldInput
                    field={{
                      key: "mapZoneIds",
                      fieldType: "MAP_ZONES",
                      label: "Vị trí Sơ đồ 2D",
                    }}
                    value={mapZoneIds}
                    onChange={(v) => setMapZoneIds(Array.isArray(v) ? v.map(String) : [])}
                    mapBlocks={mapBlocks}
                    size={inputSize}
                  />
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Mã nội bộ</span>
                <input
                  value={internalCode}
                  onChange={(e) => setInternalCode(e.target.value)}
                  placeholder="VD: DM-0012"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Nhà cung cấp</span>
                <select
                  value={supplierId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const sup = suppliers.find((s) => s.id === id);
                    setSupplierId(id);
                    setSupplierName(sup?.name ?? "");
                    if (sup) {
                      setAlertDaysBefore(sup.alertDaysBefore);
                      if (typeof sup.pullDaysBefore === "number") {
                        setPullDaysBefore(sup.pullDaysBefore);
                      }
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">-- Chọn NCC --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.supportsReturn ? "Có HT" : "Không HT"} • {s.alertDaysBefore}d)
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Thời hạn báo date (ngày)
                </span>
                <NumberStepper
                  value={alertDaysBefore}
                  min={0}
                  size={inputSize}
                  onChange={setAlertDaysBefore}
                />
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  Phương án xử lý mặc định
                </span>
                <select
                  value={defaultHandlingRuleId}
                  onChange={(e) => setDefaultHandlingRuleId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white h-12"
                >
                  <option value="">-- Chọn phương án --</option>
                  {handlingRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (trước {r.daysBeforeExpiry} ngày)
                    </option>
                  ))}
                </select>
              </label>

              {visibleCustomFields.map((cf) => (
                <div
                  key={cf.id}
                  className={
                    cf.fieldType === "RICH_TEXT" ||
                    cf.fieldType === "LONG_TEXT" ||
                    cf.fieldType === "MAP_ZONES" ||
                    cf.fieldType === "MFG_DURATION" ||
                    cf.fieldType === "SELECT" ||
                    cf.fieldType === "MULTI_SELECT"
                      ? "space-y-1 sm:col-span-2"
                      : "space-y-1"
                  }
                >
                  <span className="text-xs font-medium text-slate-700">
                    {cf.label}
                    {cf.isRequired ? " *" : ""}
                  </span>
                  <DynamicFieldInput
                    field={cf}
                    value={customValues[cf.key]}
                    onChange={(val) =>
                      setCustomValues((prev) => ({ ...prev, [cf.key]: val }))
                    }
                    mapBlocks={mapBlocks}
                    size={inputSize}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
