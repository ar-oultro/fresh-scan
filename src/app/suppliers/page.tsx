"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckSquare,
  Columns3,
  Download,
  FileSpreadsheet,
  Pencil,
  Phone,
  Plus,
  Search,
  Square,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { DynamicFieldDisplay } from "@/components/fields/DynamicFieldDisplay";
import {
  DynamicFieldInput,
  NumberStepper,
} from "@/components/fields/DynamicFieldInput";
import {
  SmartPasteModal,
  type SmartPasteTargetField,
} from "@/components/import/SmartPasteModal";
import type { CustomFieldDto } from "@/components/scan/types";
import { useUndoToast } from "@/components/settings/SettingsContext";
import { FujiBulkActionBar } from "@/components/ui/FujiBulkActionBar";
import { FujiPageLoader } from "@/components/ui/FujiLoading";
import {
  FujiPaginationBar,
  FujiTableShell,
  useTablePagination,
} from "@/components/ui/FujiTableShell";
import { PULL_PRESET_OPTIONS } from "@/lib/utils";

interface Supplier {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  supportsReturn: boolean;
  pullDaysBefore?: number;
  alertDaysBefore: number;
  note: string | null;
  customData: Record<string, unknown>;
  _count?: { products: number };
}

interface SupplierFormState {
  code: string;
  name: string;
  phone: string;
  supportsReturn: boolean;
  pullDaysBefore: number;
  alertDaysBefore: number;
  note: string;
  customData: Record<string, unknown>;
}

const EMPTY_FORM: SupplierFormState = {
  code: "",
  name: "",
  phone: "",
  supportsReturn: true,
  pullDaysBefore: 1,
  alertDaysBefore: 7,
  note: "",
  customData: {},
};

export default function SuppliersPage() {
  const { showToast } = useUndoToast();
  const [items, setItems] = useState<Supplier[]>([]);
  const [fields, setFields] = useState<CustomFieldDto[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SupplierFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showPullPanel, setShowPullPanel] = useState(false);

  const pagination = useTablePagination(items, "suppliers", 20);
  const paginationProps = {
    page: pagination.page,
    totalPages: pagination.totalPages,
    pageSize: pagination.pageSize,
    totalItems: pagination.totalItems,
    startIndex: pagination.startIndex,
    endIndex: pagination.endIndex,
    onPageChange: pagination.setPage,
    onPageSizeChange: pagination.setPageSize,
  };

  const load = useCallback(async (q = query) => {
    setLoading(true);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const [sRes, fRes] = await Promise.all([
        fetch(`/api/suppliers${qs}`, { cache: "no-store" }),
        fetch("/api/custom-fields?scope=SUPPLIER", { cache: "no-store" }),
      ]);
      const [sData, fData] = await Promise.all([sRes.json(), fRes.json()]);
      if (sRes.ok) {
        const nextItems: Supplier[] = sData.items ?? [];
        setItems(nextItems);
        const validSet = new Set(nextItems.map((s) => s.id));
        setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
      }
      if (fRes.ok) setFields(fData.items ?? []);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load("");
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extraFields = useMemo(
    () => fields.filter((f) => !f.isSystem),
    [fields]
  );
  const visibleExtraTableFields = useMemo(
    () => extraFields.filter((f) => f.showInTable),
    [extraFields]
  );

  const smartPasteTargetFields = useMemo<SmartPasteTargetField[]>(() => {
    const base: SmartPasteTargetField[] = [
      { key: "code", label: "Mã NCC" },
      { key: "name", label: "Tên Nhà cung cấp", required: true },
      { key: "phone", label: "Số điện thoại" },
      { key: "supportsReturn", label: "Hỗ trợ đổi trả (Có/Không)" },
      { key: "pullDaysBefore", label: "Thu hàng trước HSD (ngày)" },
      { key: "alertDaysBefore", label: "Báo date trước Ngày thu (ngày)" },
      { key: "note", label: "Ghi chú chính sách" },
    ];
    for (const f of extraFields) {
      base.push({
        key: f.key,
        label: f.label,
        required: Boolean(f.isRequired),
      });
    }
    return base;
  }, [extraFields]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const url = editingId ? `/api/suppliers/${editingId}` : "/api/suppliers";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code.trim() || null,
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          supportsReturn: form.supportsReturn,
          pullDaysBefore: form.pullDaysBefore,
          alertDaysBefore: form.alertDaysBefore,
          note: form.note.trim() || null,
          customData: form.customData,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || "Lưu thất bại");
        return;
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      showToast(
        editingId ? "Đã cập nhật Nhà cung cấp" : "Đã thêm Nhà cung cấp mới"
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (s: Supplier) => {
    setEditingId(s.id);
    setError(null);
    const customVals: Record<string, unknown> = {};
    for (const f of extraFields) {
      if (s.customData && f.key in s.customData) {
        customVals[f.key] = s.customData[f.key];
      }
    }
    setForm({
      code: s.code ?? "",
      name: s.name,
      phone: s.phone ?? "",
      supportsReturn: s.supportsReturn,
      pullDaysBefore: s.pullDaysBefore ?? 1,
      alertDaysBefore: s.alertDaysBefore,
      note: s.note ?? "",
      customData: customVals,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (s: Supplier) => {
    if (!confirm(`Xoá nhà cung cấp "${s.code ? `[${s.code}] ` : ""}${s.name}"?`)) {
      return;
    }
    const res = await fetch(`/api/suppliers/${s.id}`, { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("fuji-trash-updated"));
      showToast(`Đã đưa NCC ${s.name} vào Thùng rác`);
      await load();
    } else {
      showToast("Không thể xoá NCC", undefined, { isError: true });
    }
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageIds = useMemo(
    () => pagination.paginatedItems.map((s) => s.id),
    [pagination.paginatedItems]
  );
  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllOnPage = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  const runBulkPatch = async (
    patch: Record<string, unknown>,
    successMsg: (count: number) => string
  ) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      let okCount = 0;
      for (const id of selectedIds) {
        const res = await fetch(`/api/suppliers/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) okCount += 1;
      }
      if (okCount > 0) {
        showToast(successMsg(okCount));
        await load();
      } else {
        showToast("Không thể cập nhật các NCC đã chọn", undefined, {
          isError: true,
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (
      !confirm(
        `Đưa ${selectedIds.length} nhà cung cấp đã chọn vào Thùng rác?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    try {
      let okCount = 0;
      const deletedSet = new Set<string>();
      for (const id of selectedIds) {
        const res = await fetch(`/api/suppliers/${id}`, { method: "DELETE" });
        if (res.ok) {
          okCount += 1;
          deletedSet.add(id);
        }
      }
      if (okCount > 0) {
        window.dispatchEvent(new Event("fuji-trash-updated"));
        setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
        showToast(`Đã đưa ${okCount} NCC vào Thùng rác`);
        await load();
      } else {
        showToast("Không thể xóa các NCC đã chọn", undefined, {
          isError: true,
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const exportSuppliersToExcel = (targetRows: Supplier[], suffix: string) => {
    const rows = targetRows.map((s) => {
      const base: Record<string, unknown> = {
        "Mã NCC": s.code ?? "",
        "Tên NCC": s.name,
        "Hỗ trợ đổi trả": s.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ",
        "Thu trước HSD mặc định (ngày)": s.pullDaysBefore ?? 1,
        "Báo date trước Ngày thu (ngày)": s.alertDaysBefore,
        "Số SP liên kết": s._count?.products ?? 0,
        "SĐT": s.phone ?? "",
        "Ghi chú": (s.note ?? "").replace(/<[^>]+>/g, " ").trim(),
      };
      for (const f of extraFields) {
        const val = s.customData?.[f.key];
        base[f.label] = Array.isArray(val) ? val.join(", ") : val ?? "";
      }
      return base;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "NhaCungCap");
    XLSX.writeFile(
      wb,
      `fujimart-nha-cung-cap-${suffix}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleExportExcel = () => {
    exportSuppliersToExcel(items, "tat-ca");
  };

  const handleBulkExportExcel = () => {
    const selectedRows = items.filter((s) => selectedSet.has(s.id));
    if (selectedRows.length === 0) return;
    exportSuppliersToExcel(selectedRows, `da-chon-${selectedRows.length}`);
    showToast(`Đã xuất Excel ${selectedRows.length} NCC đã chọn`);
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="fuji-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F58220] to-[#DE6E12] text-white flex items-center justify-center shrink-0 shadow-md">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#2A1A10] tracking-tight">
              Quản lý Nhà cung cấp (NCC)
            </h1>
            <p className="text-xs sm:text-sm text-[#6B5344] mt-0.5">
              Cấu hình Mã NCC, chính sách hỗ trợ đổi trả & số ngày báo date trước — hỗ trợ dán thẳng từ Excel
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin?tab=SUPPLIER"
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[44px]"
          >
            <Columns3 className="w-4 h-4 text-[#F58220]" />
            <span>Quản lý cột ({fields.length})</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
            className="fuji-btn-green text-xs sm:text-sm px-3.5 py-2.5 min-h-[44px]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Dán / Nhập Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[44px]"
          >
            <Download className="w-4 h-4 text-[#5CC438]" />
            <span>Xuất Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setError(null);
              setForm(EMPTY_FORM);
              setShowForm((v) => (editingId ? true : !v));
            }}
            className="fuji-btn-primary text-xs sm:text-sm px-4 py-2.5 min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>+ Thêm NCC</span>
          </button>
        </div>
      </div>

      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
        className="fuji-card p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <div className="relative flex-1">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo Mã NCC, Tên nhà cung cấp, SĐT..."
            className="fuji-input pr-10"
          />
          <Search className="w-4 h-4 text-[#6B5344] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        <button
          type="submit"
          className="fuji-btn-wood min-h-[46px] text-sm px-5"
        >
          <Search className="w-4 h-4 text-[#F58220]" />
          <span>Tìm NCC</span>
        </button>
      </form>

      {/* Form Thêm / Sửa NCC */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="fuji-card p-4 sm:p-6 border-2 border-[#F58220]/70 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6D5C3]">
            <h2 className="text-base sm:text-lg font-extrabold text-[#2A1A10]">
              {editingId ? "Cập nhật Nhà cung cấp" : "Thêm Nhà cung cấp mới"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="p-2 rounded-xl text-[#6B5344] hover:bg-[#FAF3E8]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Mã NCC (Code)
              </span>
              <input
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="VD: 254000001436"
                className="fuji-input font-mono font-bold"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Tên Nhà cung cấp *
              </span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: Công ty cổ phần thực phẩm Thủy Tạ (Kem)"
                className="fuji-input"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                SĐT liên hệ
              </span>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="09xx..."
                className="fuji-input"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Hỗ trợ đổi trả
              </span>
              <select
                value={form.supportsReturn ? "YES" : "NO"}
                onChange={(e) =>
                  setForm({ ...form, supportsReturn: e.target.value === "YES" })
                }
                className="fuji-input"
              >
                <option value="YES">Có hỗ trợ đổi / trả hàng cận date</option>
                <option value="NO">Không hỗ trợ (tự giảm giá / huỷ)</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#2A1A10] uppercase block">
                Thu hàng trước HSD mặc định (ngày) *
              </span>
              <NumberStepper
                value={form.pullDaysBefore}
                min={0}
                onChange={(n) => setForm({ ...form, pullDaysBefore: n })}
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PULL_PRESET_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setForm({ ...form, pullDaysBefore: opt.days })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      form.pullDaysBefore === opt.days
                        ? "bg-[#F58220] border-[#DE6E12] text-white"
                        : "bg-[#FAF3E8] border-[#E6D5C3] text-[#2A1A10]"
                    }`}
                    title={opt.hint}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase block">
                Báo date trước Ngày thu (ngày) *
              </span>
              <NumberStepper
                value={form.alertDaysBefore}
                min={0}
                onChange={(n) => setForm({ ...form, alertDaysBefore: n })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#2A1A10] uppercase">
              Ghi chú chính sách (hỗ trợ định dạng Rich Text)
            </label>
            <DynamicFieldInput
              field={{ fieldType: "RICH_TEXT", label: "Ghi chú chính sách" }}
              value={form.note}
              onChange={(val) =>
                setForm({ ...form, note: typeof val === "string" ? val : "" })
              }
            />
          </div>

          {extraFields.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {extraFields.map((f) => (
                <div key={f.id} className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#2A1A10] uppercase">
                    {f.label}
                    {f.isRequired ? " *" : ""}
                  </label>
                  <DynamicFieldInput
                    field={f}
                    value={form.customData[f.key] ?? ""}
                    onChange={(val) =>
                      setForm((prev) => ({
                        ...prev,
                        customData: { ...prev.customData, [f.key]: val },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E6D5C3]">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2.5 rounded-xl border border-[#D9C3AC] text-sm font-bold text-[#6B5344]"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="fuji-btn-primary text-sm"
            >
              <span>{saving ? "Đang lưu..." : "Lưu NCC"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="px-1 text-xs sm:text-sm text-[#E6D5C3] font-semibold">
        Tổng cộng <strong className="text-[#F58220]">{items.length}</strong> nhà cung cấp
      </div>

      {/* Desktop Table */}
      {loading ? (
        <FujiPageLoader message="Đang tải danh sách nhà cung cấp..." />
      ) : (
      <>
      <div className="hidden md:block">
        <FujiTableShell pagination={paginationProps}>
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF3E8] border-b border-[#E6D5C3] text-xs text-[#6B5344] uppercase font-bold">
              <tr>
                <th className="w-11 px-3 py-3 sticky left-0 bg-[#FAF3E8] z-10">
                  <button
                    type="button"
                    onClick={toggleSelectAllPage}
                    aria-label="Chọn tất cả NCC trên trang"
                    className="p-1 rounded-lg hover:bg-[#EFE2D0] text-[#2A1A10] cursor-pointer"
                  >
                    {allOnPageSelected ? (
                      <CheckSquare className="w-4 h-4 text-[#F58220]" />
                    ) : (
                      <Square className="w-4 h-4 text-[#8C7260]" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3 sticky left-11 bg-[#FAF3E8] z-10">
                  Mã NCC
                </th>
                <th className="px-4 py-3">Tên Nhà cung cấp</th>
                <th className="px-4 py-3">Hỗ trợ đổi trả</th>
                <th className="px-4 py-3">Thu trước HSD</th>
                <th className="px-4 py-3">Báo date trước ngày thu</th>
                <th className="px-4 py-3">Số SP</th>
                <th className="px-4 py-3">SĐT</th>
                <th className="px-4 py-3">Ghi chú</th>
                {visibleExtraTableFields.map((f) => (
                  <th key={f.id} className="px-4 py-3 text-[#B45309]">
                    {f.label}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E4D6]">
              {pagination.paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={10 + visibleExtraTableFields.length}
                    className="px-4 py-10 text-center text-[#6B5344]"
                  >
                    Chưa có nhà cung cấp nào. Bấm{" "}
                    <strong>Dán / Nhập Excel</strong> hoặc{" "}
                    <strong>+ Thêm NCC</strong> để bắt đầu.
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((s) => {
                  const checked = selectedSet.has(s.id);
                  const stickyBg = checked ? "bg-[#FFF8EE]" : "bg-[#FFFBF5]";
                  return (
                    <tr
                      key={s.id}
                      className={
                        checked
                          ? "bg-[#FFF8EE]"
                          : "hover:bg-[#FAF3E8]/60"
                      }
                    >
                      <td className={`w-11 px-3 py-3 sticky left-0 z-10 ${stickyBg}`}>
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(s.id)}
                          aria-label={`Chọn ${s.name}`}
                          className="p-1 rounded-lg hover:bg-[#EFE2D0] cursor-pointer"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#F58220]" />
                          ) : (
                            <Square className="w-4 h-4 text-[#8C7260]" />
                          )}
                        </button>
                      </td>
                      <td className={`px-4 py-3 sticky left-11 z-10 ${stickyBg}`}>
                        {s.code ? (
                          <span className="inline-block font-mono text-sm font-black px-2.5 py-1 rounded-lg bg-[#2C1D14] text-[#FDF6EC]">
                            {s.code}
                          </span>
                        ) : (
                          <span className="text-xs italic text-[#6B5344]/60">
                            Chưa có mã
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#2A1A10] whitespace-normal min-w-[220px]">
                        {s.name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            s.supportsReturn
                              ? "px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700 border border-red-200"
                          }
                        >
                          {s.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-red-700">
                        -{s.pullDaysBefore ?? 1} ngày
                      </td>
                      <td className="px-4 py-3 font-bold text-[#B45309]">
                        Trước {s.alertDaysBefore} ngày
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#6B5344]">
                        {s._count?.products ?? 0} SP
                      </td>
                      <td className="px-4 py-3">
                        {s.phone ? (
                          <a
                            href={`tel:${s.phone}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#2A1A10] hover:text-[#F58220]"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4DA32F]" />
                            <span>{s.phone}</span>
                          </a>
                        ) : (
                          <span className="text-[#6B5344]/60">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-normal max-w-xs">
                        <DynamicFieldDisplay
                          field={{ fieldType: "RICH_TEXT", label: "Ghi chú" }}
                          value={s.note}
                          compact
                        />
                      </td>
                      {visibleExtraTableFields.map((f) => (
                        <td key={f.id} className="px-4 py-3">
                          <DynamicFieldDisplay
                            field={f}
                            value={s.customData?.[f.key]}
                            compact
                          />
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleEdit(s)}
                          className="p-2 rounded-xl text-[#6B5344] hover:text-[#F58220] hover:bg-[#FAF3E8]"
                          title="Sửa NCC"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(s)}
                          className="p-2 rounded-xl text-[#6B5344] hover:text-red-600 hover:bg-red-50 ml-1"
                          title="Xoá NCC"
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
        </FujiTableShell>
      </div>

      {/* Mobile Touch Cards */}
      <div className="md:hidden space-y-3">
        {items.length > 0 && (
          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} compact />
          </div>
        )}
        {pagination.paginatedItems.length === 0 ? (
          <div className="fuji-card p-6 text-center text-sm text-[#6B5344]">
            Chưa có nhà cung cấp nào. Bấm <strong>Dán / Nhập Excel</strong> hoặc{" "}
            <strong>+ Thêm NCC</strong>.
          </div>
        ) : (
          pagination.paginatedItems.map((s) => {
            const checked = selectedSet.has(s.id);
            return (
              <div
                key={s.id}
                className={`fuji-card p-4 space-y-3 ${
                  checked ? "ring-2 ring-[#F58220] bg-[#FFF8EE]" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSelectOne(s.id)}
                      aria-label={`Chọn ${s.name}`}
                      className="mt-0.5 p-1 rounded-lg hover:bg-[#FAF3E8] shrink-0 cursor-pointer"
                    >
                      {checked ? (
                        <CheckSquare className="w-5 h-5 text-[#F58220]" />
                      ) : (
                        <Square className="w-5 h-5 text-[#8C7260]" />
                      )}
                    </button>
                    <div className="min-w-0">
                      {s.code ? (
                        <span className="inline-block font-mono text-sm font-black px-2.5 py-0.5 rounded-lg bg-[#2C1D14] text-[#FDF6EC] mb-1">
                          {s.code}
                        </span>
                      ) : (
                        <span className="inline-block text-xs italic text-[#6B5344]/70 mb-1">
                          Chưa có mã NCC
                        </span>
                      )}
                      <h3 className="text-base font-extrabold text-[#2A1A10] leading-snug">
                        {s.name}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={
                      s.supportsReturn
                        ? "shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800"
                        : "shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-700"
                    }
                  >
                    {s.supportsReturn ? "Có đổi trả" : "Không HT"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700">
                    Thu trước HSD {s.pullDaysBefore ?? 1} ngày
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    Báo trước ngày thu {s.alertDaysBefore} ngày
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FAF3E8] border border-[#E6D5C3] text-[#2A1A10]">
                    {s._count?.products ?? 0} sản phẩm
                  </span>
                  {s.phone && (
                    <a
                      href={`tel:${s.phone}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{s.phone}</span>
                    </a>
                  )}
                </div>

                {s.note && (
                  <div className="p-2.5 rounded-xl bg-[#FAF3E8] border border-[#E6D5C3] text-xs">
                    <DynamicFieldDisplay
                      field={{ fieldType: "RICH_TEXT", label: "Ghi chú" }}
                      value={s.note}
                      compact
                    />
                  </div>
                )}

                {visibleExtraTableFields.length > 0 && (
                  <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-[#F0E4D6] text-xs">
                    {visibleExtraTableFields.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-start justify-between gap-2"
                      >
                        <span className="font-bold text-[#6B5344]">
                          {f.label}:
                        </span>
                        <div className="text-right">
                          <DynamicFieldDisplay
                            field={f}
                            value={s.customData?.[f.key]}
                            compact
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleEdit(s)}
                    className="fuji-btn-wood min-h-[44px] text-xs"
                  >
                    <Pencil className="w-4 h-4 text-[#F58220]" />
                    <span>Sửa NCC</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(s)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 text-red-700 font-bold text-xs"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xoá NCC</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
        {items.length > 0 && (
          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} />
          </div>
        )}
      </div>
      </>
      )}

      <FujiBulkActionBar
        selectedCount={selectedIds.length}
        totalOnPage={pagination.paginatedItems.length}
        onSelectAllPage={selectAllOnPage}
        onClear={() => {
          setSelectedIds([]);
          setShowPullPanel(false);
        }}
      >
        <button
          type="button"
          disabled={bulkBusy}
          onClick={() =>
            void runBulkPatch(
              { supportsReturn: true },
              (n) => `Đã bật Hỗ trợ đổi trả cho ${n} NCC`
            )
          }
          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          Đổi trả: Có
        </button>

        <button
          type="button"
          disabled={bulkBusy}
          onClick={() =>
            void runBulkPatch(
              { supportsReturn: false },
              (n) => `Đã tắt Hỗ trợ đổi trả cho ${n} NCC`
            )
          }
          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          Đổi trả: Không
        </button>

        <div className="relative">
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => setShowPullPanel((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4B3426] hover:bg-[#5E4231] border border-[#F58220]/60 text-[#FDF6EC] text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#F58220]" />
            <span>Đặt ngày thu</span>
          </button>

          {showPullPanel && (
            <div className="absolute bottom-full mb-2 right-0 bg-[#2C1D14] border-2 border-[#F58220] rounded-xl p-2 shadow-2xl flex items-center gap-1.5 whitespace-nowrap">
              <span className="text-[11px] font-bold text-[#E6D5C3] px-1">
                Thu trước HSD:
              </span>
              {[1, 2, 3].map((days) => (
                <button
                  key={days}
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    setShowPullPanel(false);
                    void runBulkPatch(
                      { pullDaysBefore: days },
                      (n) => `Đã đặt Thu trước HSD -${days}d cho ${n} NCC`
                    );
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#F58220] hover:bg-[#DE6E12] text-white text-xs font-extrabold cursor-pointer"
                >
                  -{days}d
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={bulkBusy}
          onClick={handleBulkExportExcel}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4DA32F] hover:bg-[#3E8724] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Xuất Excel</span>
        </button>

        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => void handleBulkDelete()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Đưa vào Thùng rác</span>
        </button>
      </FujiBulkActionBar>

      {showPasteModal && (
        <SmartPasteModal
          entity="SUPPLIER"
          targetFields={smartPasteTargetFields}
          onClose={() => setShowPasteModal(false)}
          onImported={() => load()}
        />
      )}
    </div>
  );
}
