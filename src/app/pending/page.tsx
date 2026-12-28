"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Trash2, XCircle } from "lucide-react";
import { cn, formatDate, formatDateTime } from "@/lib/utils";

interface PendingItem {
  id: string;
  quantity: number;
  expDate: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "DISCARDED";
  note: string | null;
  pulledAt: string;
  product: { id: string; barcode: string; name: string; internalCode: string | null };
  handlingRule: { id: string; name: string; color: string } | null;
}

const STATUS_META: Record<
  PendingItem["status"],
  { label: string; className: string }
> = {
  PENDING: { label: "Chờ xử lý", className: "bg-amber-100 text-amber-800" },
  IN_PROGRESS: { label: "Đang xử lý", className: "bg-sky-100 text-sky-800" },
  COMPLETED: { label: "Đã hoàn tất", className: "bg-emerald-100 text-emerald-800" },
  DISCARDED: { label: "Đã huỷ", className: "bg-red-100 text-red-800" },
};

export default function PendingPage() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);

  const load = async (statusFilter = filter) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/pending?status=${statusFilter}`);
      const data = await res.json();
      if (res.ok) setItems(data.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const updateStatus = async (id: string, status: PendingItem["status"]) => {
    await fetch(`/api/pending/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá mục hàng chờ xử lý này?")) return;
    await fetch(`/api/pending/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hàng chờ xử lý</h1>
          <p className="text-xs text-slate-500">
            Quản lý các lô hàng đã bấm <strong>Thu hàng</strong> từ màn hình quét mã
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "PENDING", "IN_PROGRESS", "COMPLETED", "DISCARDED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
                filter === st
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              )}
            >
              {st === "ALL" ? "Tất cả" : STATUS_META[st].label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Mã vạch</th>
              <th className="px-4 py-3">Tên sản phẩm</th>
              <th className="px-4 py-3">HSD</th>
              <th className="px-4 py-3">SL thu</th>
              <th className="px-4 py-3">Phương án</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Thu lúc / Ghi chú</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Đang tải...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  Chưa có hàng chờ xử lý nào.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-sky-700">
                    {item.product.barcode}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {item.product.name}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                    {formatDate(item.expDate)}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900">{item.quantity}</td>
                  <td className="px-4 py-3">
                    {item.handlingRule ? (
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: item.handlingRule.color }}
                      >
                        {item.handlingRule.name}
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap",
                        STATUS_META[item.status].className
                      )}
                    >
                      {STATUS_META[item.status].label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <div>{formatDateTime(item.pulledAt)}</div>
                    {item.note && <div className="text-slate-700 mt-0.5">{item.note}</div>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {item.status !== "COMPLETED" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(item.id, "COMPLETED")}
                        className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                        title="Đánh dấu Đã hoàn tất"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    {item.status !== "DISCARDED" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(item.id, "DISCARDED")}
                        className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg ml-1"
                        title="Đánh dấu Đã huỷ"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 ml-1"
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
