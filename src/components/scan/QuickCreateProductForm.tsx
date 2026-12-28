"use client";

import { useState } from "react";
import { PlusCircle } from "lucide-react";
import type { CustomFieldDto, HandlingRuleDto, ProductScanDto, SupplierDto } from "./types";

interface QuickCreateProductFormProps {
  barcode: string;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  suppliers?: SupplierDto[];
  onCreated: (product: ProductScanDto) => void;
}

export function QuickCreateProductForm({
  barcode,
  customFields,
  handlingRules,
  suppliers = [],
  onCreated,
}: QuickCreateProductFormProps) {
  const [name, setName] = useState("");
  const [internalCode, setInternalCode] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [alertDaysBefore, setAlertDaysBefore] = useState(7);
  const [defaultHandlingRuleId, setDefaultHandlingRuleId] = useState("");
  const [mfgDate, setMfgDate] = useState("");
  const [expDate, setExpDate] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/products/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode,
          name,
          internalCode: internalCode || null,
          supplierId: supplierId || null,
          supplierName: supplierName || null,
          alertDaysBefore,
          defaultHandlingRuleId: defaultHandlingRuleId || null,
          customData: customValues,
          initialBatch: expDate
            ? { mfgDate: mfgDate || null, expDate, quantity }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo sản phẩm");
        return;
      }
      onCreated(data.product);
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border-2 border-sky-200 p-5 space-y-4"
    >
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
          Sản phẩm mới chưa có trong danh sách
        </div>
        <h2 className="text-lg font-bold text-slate-900 mt-2">
          Mã vạch: <span className="font-mono text-sky-700">{barcode}</span>
        </h2>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-slate-700">Tên sản phẩm *</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Sữa tươi TH True Milk 1L"
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
        </label>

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
              if (sup) setAlertDaysBefore(sup.alertDaysBefore);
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

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Thời hạn báo date (ngày)</span>
          <input
            type="number"
            min={0}
            value={alertDaysBefore}
            onChange={(e) => setAlertDaysBefore(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Phương án xử lý mặc định</span>
          <select
            value={defaultHandlingRuleId}
            onChange={(e) => setDefaultHandlingRuleId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
          >
            <option value="">-- Chọn phương án --</option>
            {handlingRules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} (trước {r.daysBeforeExpiry} ngày)
              </option>
            ))}
          </select>
        </label>

        {customFields.map((cf) => (
          <label key={cf.id} className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">{cf.label}</span>
            <input
              type={cf.fieldType === "NUMBER" ? "number" : cf.fieldType === "DATE" ? "date" : "text"}
              value={customValues[cf.key] ?? ""}
              onChange={(e) =>
                setCustomValues((prev) => ({ ...prev, [cf.key]: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </label>
        ))}
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="text-xs font-semibold text-slate-700">
          Nhập luôn Lô hàng đầu tiên (tuỳ chọn)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-slate-600">NSX</span>
            <input
              type="date"
              value={mfgDate}
              onChange={(e) => setMfgDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-slate-600">HSD</span>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-slate-600">Số lượng</span>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-semibold text-sm"
      >
        <PlusCircle className="w-5 h-5" />
        <span>{saving ? "Đang lưu..." : "Lưu sản phẩm & Mở chi tiết"}</span>
      </button>
    </form>
  );
}
