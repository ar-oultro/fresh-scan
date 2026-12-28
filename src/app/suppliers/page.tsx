"use client";

import { useEffect, useState } from "react";
import { Columns3, Pencil, Plus, Trash2 } from "lucide-react";
import {
  CustomFieldsModal,
  type CustomFieldItem,
} from "@/components/products/CustomFieldsModal";

interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  supportsReturn: boolean;
  alertDaysBefore: number;
  note: string | null;
  customData: Record<string, unknown>;
  _count?: { products: number };
}

const EMPTY_FORM = {
  name: "",
  phone: "",
  supportsReturn: true,
  alertDaysBefore: 7,
  note: "",
  customData: {} as Record<string, string>,
};

export default function SuppliersPage() {
  const [items, setItems] = useState<Supplier[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showFieldsModal, setShowFieldsModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [sRes, fRes] = await Promise.all([
        fetch("/api/suppliers"),
        fetch("/api/custom-fields?scope=SUPPLIER"),
      ]);
      const [sData, fData] = await Promise.all([sRes.json(), fRes.json()]);
      if (sRes.ok) setItems(sData.items ?? []);
      if (fRes.ok) setFields(fData.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const visibleFields = fields.filter((f) => f.showInTable);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const url = editingId ? `/api/suppliers/${editingId}` : "/api/suppliers";
    const method = editingId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const d = await res.json();
      setError(d.error || "Lưu thất bại");
      return;
    }
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    await load();
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.id);
    const customStrings: Record<string, string> = {};
    for (const f of fields) customStrings[f.key] = String(s.customData?.[f.key] ?? "");
    setForm({
      name: s.name,
      phone: s.phone ?? "",
      supportsReturn: s.supportsReturn,
      alertDaysBefore: s.alertDaysBefore,
      note: s.note ?? "",
      customData: customStrings,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá nhà cung cấp này?")) return;
    await fetch(`/api/suppliers/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quản lý Nhà cung cấp (NCC)</h1>
          <p className="text-xs text-slate-500">
            Cấu hình chính sách hỗ trợ đổi trả & số ngày báo date trước — tự động hiện và tính ngày khi mở SP
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFieldsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Columns3 className="w-4 h-4" />
            <span>Sửa cột ({fields.length})</span>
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
            <span>Thêm NCC</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3"
        >
          <div className="font-semibold text-sm">
            {editingId ? "Cập nhật Nhà cung cấp" : "Thêm Nhà cung cấp mới"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên Nhà cung cấp *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Vinamilk, TH True Milk, CP Foods..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">Có hỗ trợ hàng không?</span>
              <select
                value={form.supportsReturn ? "YES" : "NO"}
                onChange={(e) => setForm({ ...form, supportsReturn: e.target.value === "YES" })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="YES">Có hỗ trợ đổi / trả</option>
                <option value="NO">Không hỗ trợ</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">Báo date trước (ngày) *</span>
              <input
                required
                type="number"
                min={0}
                value={form.alertDaysBefore}
                onChange={(e) => setForm({ ...form, alertDaysBefore: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">SĐT liên hệ</span>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="09xx..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="text-xs font-medium text-slate-700">Ghi chú chính sách</span>
              <input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="VD: Đổi trả trước 15 ngày, báo sale thứ 2 & thứ 5"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            {fields.map((f) => (
              <label key={f.id} className="space-y-1">
                <span className="text-xs font-medium text-sky-700">{f.label}</span>
                <input
                  type={f.fieldType === "NUMBER" ? "number" : f.fieldType === "DATE" ? "date" : "text"}
                  value={form.customData[f.key] ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      customData: { ...form.customData, [f.key]: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-sky-200 px-3 py-2 text-sm"
                />
              </label>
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
              Lưu NCC
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Nhà cung cấp</th>
              <th className="px-4 py-3">Có hỗ trợ hàng?</th>
              <th className="px-4 py-3">Báo date trước</th>
              <th className="px-4 py-3">Số SP liên kết</th>
              <th className="px-4 py-3">SĐT</th>
              <th className="px-4 py-3">Ghi chú</th>
              {visibleFields.map((f) => (
                <th key={f.id} className="px-4 py-3 text-sky-700">
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Đang tải...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Chưa có nhà cung cấp nào. Bấm <strong>Thêm NCC</strong> để bắt đầu.
                </td>
              </tr>
            ) : (
              items.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        s.supportsReturn
                          ? "px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800"
                          : "px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700"
                      }
                    >
                      {s.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ"}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-amber-700">
                    Trước {s.alertDaysBefore} ngày
                  </td>
                  <td className="px-4 py-3 text-slate-600">{s._count?.products ?? 0} SP</td>
                  <td className="px-4 py-3 text-slate-600">{s.phone || "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{s.note || "—"}</td>
                  {visibleFields.map((f) => (
                    <td key={f.id} className="px-4 py-3 text-slate-700">
                      {String(s.customData?.[f.key] ?? "—")}
                    </td>
                  ))}
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleEdit(s)}
                      className="p-1.5 text-slate-500 hover:text-sky-600"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="p-1.5 text-slate-500 hover:text-red-600 ml-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showFieldsModal && (
        <CustomFieldsModal
          scope="SUPPLIER"
          title="Cột tự thêm — Nhà cung cấp"
          fields={fields}
          onClose={() => setShowFieldsModal(false)}
          onChanged={load}
        />
      )}
    </div>
  );
}
