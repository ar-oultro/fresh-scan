"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

interface HandlingRule {
  id: string;
  name: string;
  supplierName: string | null;
  daysBeforeExpiry: number;
  color: string;
  description: string | null;
  isActive: boolean;
}

const EMPTY_FORM = {
  name: "",
  supplierName: "",
  daysBeforeExpiry: 7,
  color: "#f59e0b",
  description: "",
};

export default function HandlingRulesPage() {
  const [items, setItems] = useState<HandlingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/handling-rules");
      const data = await res.json();
      if (res.ok) setItems(data.items ?? []);
      else setError(data.error);
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const url = editingId ? `/api/handling-rules/${editingId}` : "/api/handling-rules";
    const method = editingId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Lưu thất bại");
      return;
    }
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    await load();
  };

  const handleEdit = (r: HandlingRule) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      supplierName: r.supplierName ?? "",
      daysBeforeExpiry: r.daysBeforeExpiry,
      color: r.color,
      description: r.description ?? "",
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá phương án xử lý này?")) return;
    await fetch(`/api/handling-rules/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Phương án xử lý cận date</h1>
          <p className="text-xs text-slate-500">
            Cấu hình khung ngày xử lý riêng theo từng sản phẩm / nhà cung cấp
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm(EMPTY_FORM);
            setShowForm((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm phương án</span>
        </button>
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
          <div className="font-semibold text-sm text-slate-800">
            {editingId ? "Cập nhật phương án" : "Tạo phương án mới"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Tên phương án *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Trả NCC Vinamilk / Giảm giá 50%"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">Nhà cung cấp</span>
              <input
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                placeholder="Tất cả / Tên NCC"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">Xử lý trước (ngày) *</span>
              <input
                required
                type="number"
                min={0}
                value={form.daysBeforeExpiry}
                onChange={(e) => setForm({ ...form, daysBeforeExpiry: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="text-xs font-medium text-slate-700">Mô tả / Hướng dẫn nhân viên</span>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="VD: Gửi biên bản trả hàng trước 15h"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-700">Màu nhãn</span>
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="w-full h-10 rounded-xl border border-slate-300 p-1 bg-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100"
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold"
            >
              Lưu phương án
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Phương án</th>
              <th className="px-4 py-3">Nhà cung cấp</th>
              <th className="px-4 py-3">Khung xử lý</th>
              <th className="px-4 py-3">Ghi chú</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Đang tải...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Chưa có phương án nào. Hãy bấm <strong>Thêm phương án</strong>.
                </td>
              </tr>
            ) : (
              items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      {r.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.supplierName || "Chung"}</td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      Trước {r.daysBeforeExpiry} ngày
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs truncate">
                    {r.description || "—"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleEdit(r)}
                      className="p-1.5 text-slate-500 hover:text-sky-600"
                      title="Sửa"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="p-1.5 text-slate-500 hover:text-red-600 ml-1"
                      title="Xoá"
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
    </div>
  );
}
