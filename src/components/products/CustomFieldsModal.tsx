"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";

export type CustomFieldScope =
  | "PRODUCT"
  | "PENDING"
  | "HANDLING_RULE"
  | "SUPPLIER"
  | "USER";

export interface CustomFieldItem {
  id: string;
  scope: CustomFieldScope;
  key: string;
  label: string;
  fieldType: "TEXT" | "NUMBER" | "DATE" | "SELECT";
  showOnScan: boolean;
  showInTable: boolean;
}

interface Props {
  scope: CustomFieldScope;
  title?: string;
  fields: CustomFieldItem[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function CustomFieldsModal({
  scope,
  title = "Quản lý cột tự thêm",
  fields,
  onClose,
  onChanged,
}: Props) {
  const [label, setLabel] = useState("");
  const [fieldType, setFieldType] = useState<CustomFieldItem["fieldType"]>("TEXT");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editType, setEditType] = useState<CustomFieldItem["fieldType"]>("TEXT");
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/custom-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          label,
          fieldType,
          showOnScan: true,
          showInTable: true,
        }),
      });
      if (res.ok) {
        setLabel("");
        await onChanged();
      }
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (f: CustomFieldItem) => {
    setEditingId(f.id);
    setEditLabel(f.label);
    setEditType(f.fieldType);
  };

  const saveEdit = async (id: string) => {
    if (!editLabel.trim()) return;
    await fetch(`/api/custom-fields/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: editLabel.trim(), fieldType: editType }),
    });
    setEditingId(null);
    await onChanged();
  };

  const toggleVisibility = async (
    f: CustomFieldItem,
    prop: "showOnScan" | "showInTable"
  ) => {
    await fetch(`/api/custom-fields/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [prop]: !f[prop] }),
    });
    await onChanged();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá cột tự thêm này?")) return;
    await fetch(`/api/custom-fields/${id}`, { method: "DELETE" });
    await onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500">
              Thêm, sửa tên/kiểu dữ liệu hoặc xoá cột hiển thị của bảng này
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Tên cột mới (VD: Số tủ, Kệ, Người phụ trách...)"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={fieldType}
            onChange={(e) => setFieldType(e.target.value as CustomFieldItem["fieldType"])}
            className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm bg-white"
          >
            <option value="TEXT">Chữ</option>
            <option value="NUMBER">Số</option>
            <option value="DATE">Ngày</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {fields.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              Chưa có cột tự thêm nào cho bảng này.
            </div>
          ) : (
            fields.map((f) => (
              <div key={f.id} className="p-3 flex items-center justify-between gap-2 text-sm">
                {editingId === f.id ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      className="flex-1 rounded-lg border border-sky-400 px-2.5 py-1 text-sm"
                    />
                    <select
                      value={editType}
                      onChange={(e) =>
                        setEditType(e.target.value as CustomFieldItem["fieldType"])
                      }
                      className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    >
                      <option value="TEXT">Chữ</option>
                      <option value="NUMBER">Số</option>
                      <option value="DATE">Ngày</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => saveEdit(f.id)}
                      className="p-1.5 rounded-lg bg-emerald-600 text-white"
                      title="Lưu"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1.5 rounded-lg text-slate-500"
                      title="Huỷ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="font-semibold text-slate-800">{f.label}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {f.key} • {f.fieldType}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      {scope === "PRODUCT" && (
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={f.showOnScan}
                            onChange={() => toggleVisibility(f, "showOnScan")}
                          />
                          <span>Quét</span>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={f.showInTable}
                          onChange={() => toggleVisibility(f, "showInTable")}
                        />
                        <span>Bảng</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => startEdit(f)}
                        className="p-1 text-slate-400 hover:text-sky-600"
                        title="Sửa cột"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(f.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Xoá cột"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
