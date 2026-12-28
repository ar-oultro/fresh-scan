"use client";

import { useEffect, useState } from "react";
import { Columns3, Pencil, Plus, SlidersHorizontal, Tag, Trash2 } from "lucide-react";
import { CustomFieldsModal, type CustomFieldItem } from "@/components/products/CustomFieldsModal";
import {
  RuleCrudModal,
  StatusCrudModal,
  type HandlingRuleItem,
  type PendingStatusItem,
} from "@/components/pending/PendingMetaModals";
import { calcAlertDateInfo, cn, formatDate, formatDateTime } from "@/lib/utils";

interface ProductOption {
  id: string;
  barcode: string;
  name: string;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
}

interface PendingItem {
  id: string;
  productId: string;
  handlingRuleId: string | null;
  quantity: number;
  expDate: string;
  status: string;
  note: string | null;
  customData: Record<string, unknown>;
  pulledAt: string;
  product: {
    id: string;
    barcode: string;
    name: string;
    internalCode: string | null;
    alertDaysBefore: number;
    supplier: { name: string; supportsReturn: boolean; alertDaysBefore: number } | null;
  };
  handlingRule: { id: string; name: string; color: string } | null;
}

const EMPTY_FORM = {
  productId: "",
  handlingRuleId: "",
  quantity: 1,
  expDate: "",
  status: "PENDING",
  note: "",
  customData: {} as Record<string, string>,
};

export default function PendingPage() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [statuses, setStatuses] = useState<PendingStatusItem[]>([]);
  const [rules, setRules] = useState<HandlingRuleItem[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [showFieldsModal, setShowFieldsModal] = useState(false);

  const loadAll = async (statusFilter = filter) => {
    setLoading(true);
    try {
      const [iRes, stRes, rRes, pRes, fRes] = await Promise.all([
        fetch(`/api/pending?status=${statusFilter}`),
        fetch("/api/pending-statuses"),
        fetch("/api/handling-rules"),
        fetch("/api/products"),
        fetch("/api/custom-fields?scope=PENDING"),
      ]);
      const [iData, stData, rData, pData, fData] = await Promise.all([
        iRes.json(),
        stRes.json(),
        rRes.json(),
        pRes.json(),
        fRes.json(),
      ]);
      if (iRes.ok) setItems(iData.items ?? []);
      if (stRes.ok) setStatuses(stData.items ?? []);
      if (rRes.ok) setRules(rData.items ?? []);
      if (pRes.ok) setProducts(pData.items ?? []);
      if (fRes.ok) setFields(fData.items ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const visibleFields = fields.filter((f) => f.showInTable);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/pending/${editingId}` : "/api/pending";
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

  const handleEdit = (item: PendingItem) => {
    setEditingId(item.id);
    const customStrings: Record<string, string> = {};
    for (const f of fields) customStrings[f.key] = String(item.customData?.[f.key] ?? "");
    setForm({
      productId: item.productId,
      handlingRuleId: item.handlingRuleId ?? "",
      quantity: item.quantity,
      expDate: item.expDate.slice(0, 10),
      status: item.status,
      note: item.note ?? "",
      customData: customStrings,
    });
    setShowForm(true);
  };

  const updateInlineStatus = async (id: string, status: string) => {
    await fetch(`/api/pending/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Xoá mục hàng chờ xử lý này?")) return;
    await fetch(`/api/pending/${id}`, { method: "DELETE" });
    await loadAll();
  };

  const getStatusObj = (code: string) =>
    statuses.find((s) => s.code === code) ?? {
      label: code,
      color: "#64748b",
    };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Hàng chờ xử lý</h1>
          <p className="text-xs text-slate-500">
            Tự thêm SP, quản lý phương án, trạng thái và tuỳ biến cột
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStatusModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Tag className="w-4 h-4" />
            <span>QL Trạng thái</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRuleModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>QL Phương án</span>
          </button>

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
              setForm({
                ...EMPTY_FORM,
                status: statuses[0]?.code ?? "PENDING",
              });
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm SP chờ xử lý</span>
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={cn(
            "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
            filter === "ALL"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white text-slate-600 border-slate-200"
          )}
        >
          Tất cả
        </button>
        {statuses.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setFilter(st.code)}
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
              filter === st.code
                ? "text-white border-transparent"
                : "bg-white text-slate-600 border-slate-200"
            )}
            style={filter === st.code ? { backgroundColor: st.color } : undefined}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Add / Edit Pending Item Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3"
        >
          <div className="font-semibold text-sm">
            {editingId ? "Cập nhật hàng chờ xử lý" : "Thêm sản phẩm vào Hàng chờ xử lý"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              required
              disabled={Boolean(editingId)}
              value={form.productId}
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  productId: e.target.value,
                  handlingRuleId: p?.defaultHandlingRuleId ?? form.handlingRuleId,
                });
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white sm:col-span-2"
            >
              <option value="">-- Chọn sản phẩm * --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.barcode}] {p.name}
                </option>
              ))}
            </select>

            <input
              required
              type="date"
              value={form.expDate}
              onChange={(e) => setForm({ ...form, expDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <input
              required
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
              placeholder="Số lượng *"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <select
              value={form.handlingRuleId}
              onChange={(e) => setForm({ ...form, handlingRuleId: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Phương án xử lý --</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {statuses.map((st) => (
                <option key={st.id} value={st.code}>
                  {st.label}
                </option>
              ))}
            </select>

            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Ghi chú..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-3"
            />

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

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3 sticky left-0 bg-slate-50 z-10">Mã vạch</th>
              <th className="px-4 py-3">Tên sản phẩm</th>
              <th className="px-4 py-3">HSD</th>
              <th className="px-4 py-3">Ngày báo date</th>
              <th className="px-4 py-3">SL thu</th>
              <th className="px-4 py-3">Phương án</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Ghi chú</th>
              {visibleFields.map((f) => (
                <th key={f.id} className="px-4 py-3 text-sky-700">
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-3">Thu lúc</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={10 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Đang tải...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={10 + visibleFields.length} className="px-4 py-8 text-center text-slate-400">
                  Chưa có hàng chờ xử lý nào.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const stObj = getStatusObj(item.status);
                const alertDays =
                  item.product.supplier?.alertDaysBefore ?? item.product.alertDaysBefore;
                const alertInfo = calcAlertDateInfo(item.expDate, alertDays);
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-sky-700 sticky left-0 bg-white z-10">
                      {item.product.barcode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {item.product.name}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {formatDate(item.expDate)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-amber-700">
                      {alertInfo.alertDateFormatted}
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
                      <select
                        value={item.status}
                        onChange={(e) => updateInlineStatus(item.id, e.target.value)}
                        className="rounded-full px-2.5 py-1 text-xs font-semibold text-white border-0 cursor-pointer"
                        style={{ backgroundColor: stObj.color }}
                      >
                        {statuses.map((st) => (
                          <option key={st.id} value={st.code} className="text-slate-900 bg-white">
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.note || "—"}</td>
                    {visibleFields.map((f) => (
                      <td key={f.id} className="px-4 py-3 text-slate-700">
                        {String(item.customData?.[f.key] ?? "—")}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(item.pulledAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="p-1.5 text-slate-500 hover:text-sky-600"
                        title="Sửa"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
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
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showStatusModal && (
        <StatusCrudModal
          statuses={statuses}
          onClose={() => setShowStatusModal(false)}
          onChanged={() => loadAll()}
        />
      )}
      {showRuleModal && (
        <RuleCrudModal
          rules={rules}
          onClose={() => setShowRuleModal(false)}
          onChanged={() => loadAll()}
        />
      )}
      {showFieldsModal && (
        <CustomFieldsModal
          scope="PENDING"
          title="Cột tự thêm — Hàng chờ xử lý"
          fields={fields}
          onClose={() => setShowFieldsModal(false)}
          onChanged={() => loadAll()}
        />
      )}
    </div>
  );
}
