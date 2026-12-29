"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Columns3, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { DynamicFieldDisplay } from "@/components/fields/DynamicFieldDisplay";
import { useSettings } from "@/components/settings/SettingsContext";
import { FujiPageLoader } from "@/components/ui/FujiLoading";

interface HandlingRule {
  id: string;
  name: string;
  supplierName: string | null;
  daysBeforeExpiry: number;
  color: string;
  description: string | null;
  isActive: boolean;
  customData: Record<string, unknown>;
}

interface CustomFieldItem {
  id: string;
  key: string;
  label: string;
  fieldType: string;
  options?: unknown;
  isSystem?: boolean;
  showOnScan: boolean;
  showInTable: boolean;
}

const EMPTY_FORM = {
  name: "",
  supplierName: "",
  daysBeforeExpiry: 7,
  color: "#F58220",
  description: "",
  customData: {} as Record<string, string>,
};

export default function HandlingRulesPage() {
  const { showToast } = useSettings();
  const [items, setItems] = useState<HandlingRule[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, fRes] = await Promise.all([
        fetch("/api/handling-rules", { cache: "no-store" }),
        fetch("/api/custom-fields?scope=HANDLING_RULE"),
      ]);
      const [rData, fData] = await Promise.all([rRes.json(), fRes.json()]);
      if (rRes.ok) setItems(rData.items ?? []);
      else setError(rData.error);
      if (fRes.ok) setFields(fData.items ?? []);
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const extraFields = useMemo(
    () => fields.filter((f) => !f.isSystem),
    [fields]
  );
  const visibleFields = useMemo(
    () => extraFields.filter((f) => f.showInTable),
    [extraFields]
  );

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
    showToast(editingId ? "Đã cập nhật phương án xử lý" : "Đã thêm phương án xử lý mới");
    await load();
  };

  const handleEdit = (r: HandlingRule) => {
    setEditingId(r.id);
    const customStrings: Record<string, string> = {};
    for (const f of extraFields) customStrings[f.key] = String(r.customData?.[f.key] ?? "");
    setForm({
      name: r.name,
      supplierName: r.supplierName ?? "",
      daysBeforeExpiry: r.daysBeforeExpiry,
      color: r.color,
      description: r.description ?? "",
      customData: customStrings,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá phương án xử lý này?")) return;
    const res = await fetch(`/api/handling-rules/${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("Đã xoá phương án xử lý");
      await load();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#FDF6EC] tracking-tight flex items-center gap-2">
            <SlidersHorizontal className="w-6 h-6 text-[#F58220]" />
            <span>Phương án xử lý cận date</span>
          </h1>
          <p className="text-xs sm:text-sm text-[#E6D5C3]/85 mt-0.5">
            Số ngày xử lý tính từ <strong>Ngày thu hàng khỏi quầy</strong> đổ về (VD: thu trước HSD 2 ngày thì phương án 7 ngày sẽ báo trước HSD 9 ngày)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin?tab=HANDLING_RULE"
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Columns3 className="w-4 h-4 text-[#5CC438]" />
            <span>Quản lý cột ({fields.length})</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
              setShowForm((v) => !v);
            }}
            className="fuji-btn-primary text-xs sm:text-sm px-4 py-2.5 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm phương án</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="fuji-card p-5 space-y-3 border-2 border-[#F58220]"
        >
          <div className="font-bold text-base text-[#2A1A10]">
            {editingId ? "Cập nhật phương án" : "Tạo phương án mới"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#6B5344]">Tên phương án *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Trả NCC Vinamilk / Giảm giá 50%"
                className="fuji-input"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-[#6B5344]">Nhà cung cấp</span>
              <input
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                placeholder="Tất cả / Tên NCC"
                className="fuji-input"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-[#6B5344]">
                Số ngày xử lý trước Ngày thu hàng *
              </span>
              <input
                required
                type="number"
                min={0}
                value={form.daysBeforeExpiry}
                onChange={(e) => setForm({ ...form, daysBeforeExpiry: Number(e.target.value) })}
                className="fuji-input"
              />
            </label>
            <div className="sm:col-span-4 rounded-xl bg-[#FAF3E8] border border-[#E6D5C3] px-3.5 py-2 text-xs text-[#6B5344]">
              💡 <strong>Cách tính chuẩn siêu thị:</strong> Mốc báo date tính từ <strong>Ngày thu hàng khỏi quầy</strong> đổ về. Ví dụ sản phẩm thu trước HSD 2 ngày, chọn phương án <strong>{form.daysBeforeExpiry || 0} ngày</strong> → hệ thống bắt đầu báo trước HSD <strong>{(form.daysBeforeExpiry || 0) + 2} ngày</strong>.
            </div>
            <label className="space-y-1 sm:col-span-3">
              <span className="text-xs font-bold text-[#6B5344]">
                Mô tả / Hướng dẫn nhân viên
              </span>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="VD: Gửi biên bản trả hàng trước 15h"
                className="fuji-input"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold text-[#6B5344]">Màu nhãn</span>
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="w-full h-11 rounded-xl border border-[#D9C3AC] p-1 bg-white cursor-pointer"
              />
            </label>
            {extraFields.map((f) => (
              <label key={f.id} className="space-y-1">
                <span className="text-xs font-bold text-[#DE6E12]">{f.label}</span>
                <input
                  type={f.fieldType === "NUMBER" ? "number" : f.fieldType === "DATE" ? "date" : "text"}
                  value={form.customData[f.key] ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      customData: { ...form.customData, [f.key]: e.target.value },
                    })
                  }
                  className="fuji-input"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-[#6B5344] hover:bg-[#FAF3E8]"
            >
              Huỷ
            </button>
            <button type="submit" className="fuji-btn-green text-sm min-h-[42px]">
              Lưu phương án
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <FujiPageLoader message="Đang tải phương án xử lý..." />
      ) : (
      <div className="fuji-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF3E8] border-b border-[#E6D5C3] text-xs text-[#6B5344] uppercase font-bold">
              <tr>
                <th className="px-4 py-3.5">Phương án</th>
                <th className="px-4 py-3.5">Nhà cung cấp</th>
                <th className="px-4 py-3.5">Số ngày xử lý trước Ngày thu hàng</th>
                <th className="px-4 py-3.5">Ghi chú</th>
                {visibleFields.map((f) => (
                  <th key={f.id} className="px-4 py-3.5 text-[#DE6E12]">
                    {f.label}
                  </th>
                ))}
                <th className="px-4 py-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE2D0]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5 + visibleFields.length} className="px-4 py-10 text-center text-[#6B5344]">
                    Chưa có phương án nào. Hãy bấm <strong>Thêm phương án</strong>.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF3E8]/70 transition-colors">
                    <td className="px-4 py-3.5 font-bold text-[#2A1A10]">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                          style={{ backgroundColor: r.color }}
                        />
                        {r.name}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#6B5344]">
                      {r.supplierName || "Chung"}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#FFF0DC] text-[#DE6E12] border border-[#F58220]/30">
                        Trước ngày thu {r.daysBeforeExpiry} ngày
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#6B5344]">{r.description || "—"}</td>
                    {visibleFields.map((f) => (
                      <td key={f.id} className="px-4 py-3.5">
                        <DynamicFieldDisplay
                          field={f}
                          value={r.customData?.[f.key]}
                          compact
                        />
                      </td>
                    ))}
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(r)}
                          className="p-2 rounded-xl border border-[#E6D5C3] bg-[#FAF3E8] text-[#2A1A10] hover:bg-[#EFE2D0]"
                          title="Sửa"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(r.id)}
                          className="p-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          title="Xoá"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
}
