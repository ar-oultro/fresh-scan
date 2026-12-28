"use client";

import { useEffect, useRef, useState } from "react";
import { Columns3, Download, Pencil, Plus, Search, Trash2, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import { CustomFieldsModal, type CustomFieldItem } from "@/components/products/CustomFieldsModal";
import {
  calcAlertDateInfo,
  cn,
  daysUntilExpiry,
  formatDate,
  formatDateTime,
  getExpiryBadge,
} from "@/lib/utils";

interface SupplierRef {
  id: string;
  name: string;
  supportsReturn: boolean;
  alertDaysBefore: number;
}

interface ProductRow {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string;
  supplierId: string | null;
  supplierName: string | null;
  supplier: SupplierRef | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
  defaultHandlingRule: { id: string; name: string; color: string } | null;
  customData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  batches: { id: string; mfgDate: string | null; expDate: string; quantity: number }[];
}

interface RuleOption {
  id: string;
  name: string;
}

const EMPTY_FORM = {
  barcode: "",
  name: "",
  internalCode: "",
  supplierId: "",
  supplierName: "",
  alertDaysBefore: 7,
  defaultHandlingRuleId: "",
  customData: {} as Record<string, string>,
};

export default function ProductsPage() {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [rules, setRules] = useState<RuleOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRef[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [showFieldsModal, setShowFieldsModal] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadAll = async (q = query) => {
    setLoading(true);
    try {
      const [pRes, fRes, rRes, sRes] = await Promise.all([
        fetch(`/api/products?q=${encodeURIComponent(q)}`),
        fetch("/api/custom-fields?scope=PRODUCT"),
        fetch("/api/handling-rules"),
        fetch("/api/suppliers"),
      ]);
      const [pData, fData, rData, sData] = await Promise.all([
        pRes.json(),
        fRes.json(),
        rRes.json(),
        sRes.json(),
      ]);
      if (pRes.ok) setItems(pData.items ?? []);
      if (fRes.ok) setFields(fData.items ?? []);
      if (rRes.ok) setRules(rData.items ?? []);
      if (sRes.ok) setSuppliers(sData.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibleFields = fields.filter((f) => f.showInTable);

  const handleSupplierSelect = (supId: string) => {
    const sup = suppliers.find((s) => s.id === supId);
    setForm((prev) => ({
      ...prev,
      supplierId: supId,
      supplierName: sup?.name ?? prev.supplierName,
      alertDaysBefore: sup ? sup.alertDaysBefore : prev.alertDaysBefore,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/products/${editingId}` : "/api/products";
    const method = editingId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadAll();
    }
  };

  const handleEdit = (p: ProductRow) => {
    setEditingId(p.id);
    const customStrings: Record<string, string> = {};
    for (const f of fields) customStrings[f.key] = String(p.customData?.[f.key] ?? "");
    setForm({
      barcode: p.barcode,
      name: p.name,
      internalCode: p.internalCode ?? "",
      supplierId: p.supplierId ?? "",
      supplierName: p.supplier?.name ?? p.supplierName ?? "",
      alertDaysBefore: p.supplier?.alertDaysBefore ?? p.alertDaysBefore,
      defaultHandlingRuleId: p.defaultHandlingRuleId ?? "",
      customData: customStrings,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá sản phẩm và toàn bộ lô liên quan?")) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const handleExportExcel = () => {
    const rows = items.map((p) => {
      const nearest = p.batches[0];
      const totalQty = p.batches.reduce((s, b) => s + b.quantity, 0);
      const alertDays = p.supplier?.alertDaysBefore ?? p.alertDaysBefore;
      const alertInfo = nearest ? calcAlertDateInfo(nearest.expDate, alertDays) : null;
      const base: Record<string, unknown> = {
        "Mã vạch": p.barcode,
        "Tên SP": p.name,
        "Mã nội bộ": p.internalCode ?? "",
        "Nhà cung cấp": p.supplier?.name ?? p.supplierName ?? "",
        "Hỗ trợ NCC": p.supplier ? (p.supplier.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ") : "",
        "HSD gần nhất": nearest ? formatDate(nearest.expDate) : "",
        "Ngày cần báo date": alertInfo ? alertInfo.alertDateFormatted : "",
        "Tổng SL": totalQty,
        "Báo date trước (ngày)": alertDays,
        "Phương án xử lý": p.defaultHandlingRule?.name ?? "",
        "Thời gian sửa": formatDateTime(p.updatedAt),
      };
      for (const f of fields) base[f.label] = p.customData?.[f.key] ?? "";
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "TheoDoiHSD");
    XLSX.writeFile(wb, `freshscan-theo-doi-hsd-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const mapped = raw
        .map((r) => ({
          barcode: String(r["Mã vạch"] ?? r["barcode"] ?? "").trim(),
          name: String(r["Tên SP"] ?? r["name"] ?? "").trim(),
          internalCode: r["Mã nội bộ"] ? String(r["Mã nội bộ"]) : null,
          supplierName: r["Nhà cung cấp"] ? String(r["Nhà cung cấp"]) : null,
          alertDaysBefore: Number(r["Báo date (ngày)"] ?? r["Báo date trước (ngày)"] ?? 7) || 7,
          expDate: r["HSD"] ? String(r["HSD"]) : null,
          quantity: r["Số lượng"] ? Number(r["Số lượng"]) : undefined,
        }))
        .filter((r) => r.barcode && r.name);

      if (mapped.length === 0) {
        setMessage("Không tìm thấy cột 'Mã vạch' và 'Tên SP' trong file Excel.");
        return;
      }
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: mapped }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(`Đã import thành công ${data.imported} sản phẩm.`);
        await loadAll();
      } else {
        setMessage(data.error || "Import thất bại");
      }
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Theo dõi HSD</h1>
          <p className="text-xs text-slate-500">
            Ưu tiên Mã vạch cột đầu, tự tính ngày cần báo date theo NCC & hỗ trợ thêm/sửa/xoá cột
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFieldsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Columns3 className="w-4 h-4" />
            <span>Sửa cột ({fields.length})</span>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Upload className="w-4 h-4" />
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-4 h-4" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm SP</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800">
          {message}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadAll(query);
        }}
        className="flex gap-2"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo Mã vạch, Tên SP, Mã nội bộ, Nhà cung cấp..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium"
        >
          <Search className="w-4 h-4" />
          <span>Tìm</span>
        </button>
      </form>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3"
        >
          <div className="font-semibold text-sm">
            {editingId ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="Mã vạch *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Tên sản phẩm *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
            />
            <input
              value={form.internalCode}
              onChange={(e) => setForm({ ...form, internalCode: e.target.value })}
              placeholder="Mã nội bộ"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.supplierId}
              onChange={(e) => handleSupplierSelect(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Chọn Nhà cung cấp --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.supportsReturn ? "Có hỗ trợ" : "Không HT"} • báo trước {s.alertDaysBefore}d)
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={form.alertDaysBefore}
              onChange={(e) => setForm({ ...form, alertDaysBefore: Number(e.target.value) })}
              placeholder="Báo date trước (ngày)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={form.defaultHandlingRuleId}
              onChange={(e) => setForm({ ...form, defaultHandlingRuleId: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Phương án xử lý --</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {fields.map((f) => (
              <input
                key={f.id}
                type={f.fieldType === "NUMBER" ? "number" : f.fieldType === "DATE" ? "date" : "text"}
                value={form.customData[f.key] ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customData: { ...form.customData, [f.key]: e.target.value },
                  })
                }
                placeholder={f.label}
                className="rounded-xl border border-sky-200 px-3 py-2 text-sm"
              />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl text-sm text-slate-600"
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold"
            >
              Lưu
            </button>
          </div>
        </form>
      )}

      {/* Horizontal-scroll table on mobile (no cell wrapping) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3 sticky left-0 bg-slate-50 z-10">Mã vạch</th>
              <th className="px-4 py-3">Tên SP</th>
              <th className="px-4 py-3">Mã nội bộ</th>
              <th className="px-4 py-3">Nhà cung cấp</th>
              <th className="px-4 py-3">Hỗ trợ NCC</th>
              <th className="px-4 py-3">HSD gần nhất</th>
              <th className="px-4 py-3">Ngày cần báo date</th>
              <th className="px-4 py-3">SL tồn</th>
              <th className="px-4 py-3">Báo trước</th>
              <th className="px-4 py-3">Phương án xử lý</th>
              {visibleFields.map((f) => (
                <th key={f.id} className="px-4 py-3 text-sky-700">
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-3">Cập nhật</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={12 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Đang tải...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={12 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Chưa có sản phẩm nào. Bạn có thể bấm <strong>Import Excel</strong> hoặc <strong>Thêm SP</strong>.
                </td>
              </tr>
            ) : (
              items.map((p) => {
                const nearest = p.batches[0];
                const totalQty = p.batches.reduce((s, b) => s + b.quantity, 0);
                const alertDays = p.supplier?.alertDaysBefore ?? p.alertDaysBefore;
                const badge = nearest
                  ? getExpiryBadge(daysUntilExpiry(nearest.expDate), alertDays)
                  : null;
                const alertInfo = nearest
                  ? calcAlertDateInfo(nearest.expDate, alertDays)
                  : null;

                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-sky-700 sticky left-0 bg-white z-10">
                      {p.barcode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                    <td className="px-4 py-3 text-slate-600">{p.internalCode || "—"}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {p.supplier?.name ?? p.supplierName ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      {p.supplier ? (
                        <span
                          className={
                            p.supplier.supportsReturn
                              ? "px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800"
                              : "px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700"
                          }
                        >
                          {p.supplier.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ"}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {nearest && badge ? (
                        <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-semibold", badge.className)}>
                          {formatDate(nearest.expDate)} • {badge.label}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">Chưa có lô</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {alertInfo ? (
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-xs font-semibold",
                            alertInfo.urgent
                              ? "bg-red-100 text-red-700"
                              : "bg-sky-100 text-sky-800"
                          )}
                        >
                          {alertInfo.alertDateFormatted} ({alertInfo.statusText})
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{totalQty}</td>
                    <td className="px-4 py-3 text-slate-600">{alertDays} ngày</td>
                    <td className="px-4 py-3">
                      {p.defaultHandlingRule ? (
                        <span
                          className="px-2 py-0.5 rounded-full text-xs font-semibold text-white"
                          style={{ backgroundColor: p.defaultHandlingRule.color }}
                        >
                          {p.defaultHandlingRule.name}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    {visibleFields.map((f) => (
                      <td key={f.id} className="px-4 py-3 text-slate-700">
                        {String(p.customData?.[f.key] ?? "—")}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(p.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleEdit(p)}
                        className="p-1.5 text-slate-500 hover:text-sky-600"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="p-1.5 text-slate-500 hover:text-red-600 ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showFieldsModal && (
        <CustomFieldsModal
          scope="PRODUCT"
          title="Cột tự thêm — Theo dõi HSD"
          fields={fields}
          onClose={() => setShowFieldsModal(false)}
          onChanged={() => loadAll()}
        />
      )}
    </div>
  );
}
