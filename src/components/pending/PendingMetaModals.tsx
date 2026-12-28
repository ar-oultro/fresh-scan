"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";

export interface PendingStatusItem {
  id: string;
  code: string;
  label: string;
  color: string;
  isResolved: boolean;
}

export interface HandlingRuleItem {
  id: string;
  name: string;
  supplierName: string | null;
  daysBeforeExpiry: number;
  color: string;
  description: string | null;
}

export function StatusCrudModal({
  statuses,
  onClose,
  onChanged,
}: {
  statuses: PendingStatusItem[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [label, setLabel] = useState("");
  const [color, setColor] = useState("#0284c7");
  const [isResolved, setIsResolved] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editColor, setEditColor] = useState("#0284c7");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const res = await fetch("/api/pending-statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, color, isResolved }),
    });
    if (res.ok) {
      setLabel("");
      await onChanged();
    }
  };

  const saveEdit = async (id: string) => {
    await fetch(`/api/pending-statuses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: editLabel, color: editColor }),
    });
    setEditingId(null);
    await onChanged();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá trạng thái này?")) return;
    await fetch(`/api/pending-statuses/${id}`, { method: "DELETE" });
    await onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Quản lý Trạng thái (Hàng chờ xử lý)</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="flex flex-wrap gap-2 items-center">
          <input
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Tên trạng thái mới (VD: Chờ xe NCC lấy)"
            className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-9 h-9 rounded-lg border border-slate-300 p-0.5"
          />
          <label className="inline-flex items-center gap-1 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={isResolved}
              onChange={(e) => setIsResolved(e.target.checked)}
            />
            <span>Đã xong</span>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {statuses.map((st) => (
            <div key={st.id} className="p-3 flex items-center justify-between gap-2 text-sm">
              {editingId === st.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    className="flex-1 rounded-lg border border-sky-400 px-2.5 py-1 text-sm"
                  />
                  <input
                    type="color"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value)}
                    className="w-8 h-8 rounded border p-0.5"
                  />
                  <button
                    type="button"
                    onClick={() => saveEdit(st.id)}
                    className="p-1.5 rounded-lg bg-emerald-600 text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: st.color }}
                    />
                    <span className="font-semibold text-slate-800">{st.label}</span>
                    {st.isResolved && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        Kết thúc
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(st.id);
                        setEditLabel(st.label);
                        setEditColor(st.color);
                      }}
                      className="p-1 text-slate-400 hover:text-sky-600"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(st.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function RuleCrudModal({
  rules,
  onClose,
  onChanged,
}: {
  rules: HandlingRuleItem[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [days, setDays] = useState(7);
  const [color, setColor] = useState("#f59e0b");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch("/api/handling-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, daysBeforeExpiry: days, color }),
    });
    if (res.ok) {
      setName("");
      await onChanged();
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá phương án xử lý này?")) return;
    await fetch(`/api/handling-rules/${id}`, { method: "DELETE" });
    await onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-5 space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Quản lý nhanh Phương án xử lý</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="flex flex-wrap gap-2 items-center">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên phương án (VD: Trả NCC / Giảm 50%)"
            className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
            title="Số ngày trước HSD"
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-9 h-9 rounded-lg border border-slate-300 p-0.5"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm</span>
          </button>
        </form>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {rules.map((r) => (
            <div key={r.id} className="p-3 flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: r.color }}
                />
                <span className="font-semibold text-slate-800">{r.name}</span>
                <span className="text-xs text-slate-500">(trước {r.daysBeforeExpiry} ngày)</span>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(r.id)}
                className="p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
