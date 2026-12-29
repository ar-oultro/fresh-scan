"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Columns3,
  Download,
  FileSpreadsheet,
  ImageIcon,
  Layers,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  ZoomIn,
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
import type {
  CustomFieldDto,
  FloorMapBlockDto,
  HandlingRuleDto,
  SupplierDto,
} from "@/components/scan/types";
import { useUndoToast } from "@/components/settings/SettingsContext";
import { FujiBulkActionBar } from "@/components/ui/FujiBulkActionBar";
import { FujiPageLoader } from "@/components/ui/FujiLoading";
import {
  FujiPaginationBar,
  FujiTableShell,
  useTablePagination,
} from "@/components/ui/FujiTableShell";
import { compressToWebp } from "@/lib/image-webp";
import { cacheCatalogProducts } from "@/lib/offline-store";
import { cn, formatDateTime, PULL_PRESET_OPTIONS } from "@/lib/utils";

interface CatalogProduct {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string | null;
  imageData: string | null;
  supplierId: string | null;
  supplierName: string | null;
  supplier: SupplierDto | null;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
  defaultHandlingRule: HandlingRuleDto | null;
  mapZoneId: string | null;
  mapZoneIds: unknown;
  customData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface CatalogFormState {
  barcode: string;
  name: string;
  internalCode: string;
  imageData: string;
  mapZoneIds: string[];
  supplierId: string;
  supplierName: string;
  pullDaysBefore: number | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string;
  customData: Record<string, unknown>;
}

const EMPTY_FORM: CatalogFormState = {
  barcode: "",
  name: "",
  internalCode: "",
  imageData: "",
  mapZoneIds: [],
  supplierId: "",
  supplierName: "",
  pullDaysBefore: null,
  alertDaysBefore: 7,
  defaultHandlingRuleId: "",
  customData: {},
};

function normalizeZoneIds(p: {
  mapZoneId?: string | null;
  mapZoneIds?: unknown;
}): string[] {
  const list = Array.isArray(p.mapZoneIds)
    ? p.mapZoneIds.map((v) => String(v).trim()).filter(Boolean)
    : [];
  if (p.mapZoneId && !list.includes(p.mapZoneId)) {
    list.unshift(p.mapZoneId);
  }
  return list;
}

export default function CatalogPage() {
  const { showToast } = useUndoToast();
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [fields, setFields] = useState<CustomFieldDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [rules, setRules] = useState<HandlingRuleDto[]>([]);
  const [mapBlocks, setMapBlocks] = useState<FloorMapBlockDto[]>([]);

  const [query, setQuery] = useState("");
  const [filterSupplierId, setFilterSupplierId] = useState("");
  const [filterZoneId, setFilterZoneId] = useState("");
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CatalogFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showPasteModal, setShowPasteModal] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [bulkSupplierId, setBulkSupplierId] = useState("");
  const [bulkPullDays, setBulkPullDays] = useState<"KEEP" | "INHERIT" | number>("KEEP");
  const [bulkRuleId, setBulkRuleId] = useState("");
  const [bulkUpdateZones, setBulkUpdateZones] = useState(false);
  const [bulkZoneIds, setBulkZoneIds] = useState<string[]>([]);
  const [zoomedProduct, setZoomedProduct] = useState<{
    src: string;
    barcode: string;
    name: string | null;
  } | null>(null);

  const imageFileRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(
    async (
      q = query,
      supId = filterSupplierId,
      zoneId = filterZoneId
    ) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (supId) params.set("supplierId", supId);
        if (zoneId) params.set("mapZoneId", zoneId);

        const [pRes, fRes, sRes, rRes, mRes] = await Promise.all([
          fetch(`/api/products?${params.toString()}`, { cache: "no-store" }),
          fetch("/api/custom-fields?scope=CATALOG", { cache: "no-store" }),
          fetch("/api/suppliers", { cache: "no-store" }),
          fetch("/api/handling-rules", { cache: "no-store" }),
          fetch("/api/floor-map", { cache: "no-store" }),
        ]);

        const [pData, fData, sData, rData, mData] = await Promise.all([
          pRes.json(),
          fRes.json(),
          sRes.json(),
          rRes.json(),
          mRes.json(),
        ]);

        if (pRes.ok) {
          const loaded = (pData.items ?? []) as CatalogProduct[];
          setItems(loaded);
          void cacheCatalogProducts(loaded).catch(() => {});
        }
        if (fRes.ok) setFields(fData.items ?? []);
        if (sRes.ok) setSuppliers(sData.items ?? []);
        if (rRes.ok) setRules(rData.items ?? []);
        if (mRes.ok && mData.map?.blocks) {
          setMapBlocks(mData.map.blocks as FloorMapBlockDto[]);
        }
      } finally {
        setLoading(false);
      }
    },
    [query, filterSupplierId, filterZoneId]
  );

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAll("", "", "");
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
    () => fields.filter((f) => f.showInTable && !f.isSystem),
    [fields]
  );

  const smartPasteTargetFields = useMemo<SmartPasteTargetField[]>(() => {
    const base: SmartPasteTargetField[] = [
      { key: "barcode", label: "Mã vạch (Barcode)", required: true },
      { key: "name", label: "Tên sản phẩm" },
      { key: "internalCode", label: "Mã nội bộ" },
      { key: "supplierCode", label: "Mã NCC" },
      { key: "supplierName", label: "Tên Nhà cung cấp" },
      { key: "alertDaysBefore", label: "Báo date trước (ngày)" },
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

  const handleOpenCreate = () => {
    setEditingId(null);
    setError(null);
    setForm(EMPTY_FORM);
    setShowForm((prev) => (editingId ? true : !prev));
  };

  const handleEdit = (p: CatalogProduct) => {
    setEditingId(p.id);
    setError(null);
    const customVals: Record<string, unknown> = {};
    for (const f of extraFields) {
      if (p.customData && f.key in p.customData) {
        customVals[f.key] = p.customData[f.key];
      }
    }
    setForm({
      barcode: p.barcode,
      name: p.name ?? "",
      internalCode: p.internalCode ?? "",
      imageData: p.imageData ?? "",
      mapZoneIds: normalizeZoneIds(p),
      supplierId: p.supplierId ?? "",
      supplierName: p.supplier?.name ?? p.supplierName ?? "",
      pullDaysBefore: p.pullDaysBefore ?? null,
      alertDaysBefore: p.supplier?.alertDaysBefore ?? p.alertDaysBefore ?? 7,
      defaultHandlingRuleId: p.defaultHandlingRuleId ?? "",
      customData: customVals,
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSupplierChange = (supId: string) => {
    const sup = suppliers.find((s) => s.id === supId);
    setForm((prev) => ({
      ...prev,
      supplierId: supId,
      supplierName: sup ? sup.name : "",
      alertDaysBefore: sup ? sup.alertDaysBefore : prev.alertDaysBefore,
    }));
  };

  const handleImagePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setError(null);
    try {
      const webp = await compressToWebp(file, 600, 0.75);
      setForm((prev) => ({ ...prev, imageData: webp }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể nén ảnh WebP");
    } finally {
      setCompressing(false);
      e.target.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.barcode.trim()) {
      setError("Vui lòng nhập Mã vạch (Barcode)");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = editingId ? `/api/products/${editingId}` : "/api/products";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode: form.barcode.trim(),
          name: form.name.trim() || null,
          internalCode: form.internalCode.trim() || null,
          imageData: form.imageData || null,
          mapZoneIds: form.mapZoneIds,
          supplierId: form.supplierId || null,
          supplierName: form.supplierName.trim() || null,
          pullDaysBefore: form.pullDaysBefore,
          alertDaysBefore: form.alertDaysBefore,
          defaultHandlingRuleId: form.defaultHandlingRuleId || null,
          customData: form.customData,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Không thể lưu sản phẩm");
        return;
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      showToast(
        editingId
          ? "Đã cập nhật sản phẩm trong Danh mục"
          : "Đã thêm sản phẩm mới vào Danh mục"
      );
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: CatalogProduct) => {
    if (
      !confirm(
        `Đưa sản phẩm "${p.barcode}"${p.name ? ` (${p.name})` : ""} vào Thùng rác?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/products/${p.id}`, { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("fuji-trash-updated"));
      showToast(`Đã đưa sản phẩm ${p.barcode} vào Thùng rác`);
      await loadAll();
    } else {
      showToast("Không thể xoá sản phẩm", undefined, { isError: true });
    }
  };

  const pagination = useTablePagination(items, "catalog", 20);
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

  const itemIdSet = useMemo(() => new Set(items.map((i) => i.id)), [items]);

  const activeSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (itemIdSet.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, itemIdSet]);

  const pageIds = useMemo(
    () => pagination.paginatedItems.map((p) => p.id),
    [pagination.paginatedItems]
  );

  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => activeSelectedIds.has(id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) next.add(id);
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
    setShowBulkAssign(false);
  };

  const resetBulkAssignForm = () => {
    setBulkSupplierId("");
    setBulkPullDays("KEEP");
    setBulkRuleId("");
    setBulkUpdateZones(false);
    setBulkZoneIds([]);
  };

  const handleBulkAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSelectedIds.size === 0) return;

    const payload: Record<string, unknown> = {};
    if (bulkSupplierId === "__CLEAR__") {
      payload.supplierId = null;
      payload.supplierName = null;
    } else if (bulkSupplierId) {
      payload.supplierId = bulkSupplierId;
    }

    if (bulkPullDays === "INHERIT") {
      payload.pullDaysBefore = null;
    } else if (typeof bulkPullDays === "number") {
      payload.pullDaysBefore = bulkPullDays;
    }

    if (bulkRuleId === "__CLEAR__") {
      payload.defaultHandlingRuleId = null;
    } else if (bulkRuleId) {
      payload.defaultHandlingRuleId = bulkRuleId;
    }

    if (bulkUpdateZones) {
      payload.mapZoneIds = bulkZoneIds;
    }

    if (Object.keys(payload).length === 0) {
      showToast("Vui lòng chọn ít nhất 1 thông tin cần gán", undefined, {
        isError: true,
      });
      return;
    }

    setBulkBusy(true);
    try {
      const ids = Array.from(activeSelectedIds);
      const results = await Promise.all(
        ids.map(async (id) => {
          const res = await fetch(`/api/products/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      setShowBulkAssign(false);
      resetBulkAssignForm();
      setSelectedIds(new Set());
      showToast(`Đã gán nhanh ${okCount}/${ids.length} sản phẩm`);
      await loadAll();
    } catch {
      showToast("Lỗi khi gán nhanh hàng loạt", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (activeSelectedIds.size === 0) return;
    if (
      !confirm(
        `Đưa ${activeSelectedIds.size} sản phẩm đã chọn vào Thùng rác?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    try {
      const ids = Array.from(activeSelectedIds);
      const results = await Promise.all(
        ids.map(async (id) => {
          const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      window.dispatchEvent(new Event("fuji-trash-updated"));
      clearSelection();
      showToast(`Đã đưa ${okCount}/${ids.length} sản phẩm vào Thùng rác`);
      await loadAll();
    } catch {
      showToast("Lỗi khi xoá hàng loạt sản phẩm", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const exportCatalogToExcel = (
    sourceItems: CatalogProduct[],
    filenamePrefix: string
  ) => {
    const rows = sourceItems.map((p) => {
      const zoneLabels = normalizeZoneIds(p)
        .map((id) => mapBlocks.find((b) => b.id === id)?.label || id)
        .join(", ");
      const base: Record<string, unknown> = {
        "Mã vạch": p.barcode,
        "Tên SP": p.name ?? "",
        "Mã nội bộ": p.internalCode ?? "",
        "Mã NCC": p.supplier?.code ?? "",
        "Nhà cung cấp": p.supplier?.name ?? p.supplierName ?? "",
        "Vị trí Sơ đồ 2D": zoneLabels,
        "Phương án xử lý": p.defaultHandlingRule?.name ?? "",
        "Báo date trước (ngày)": p.supplier?.alertDaysBefore ?? p.alertDaysBefore,
        "Cập nhật": formatDateTime(p.updatedAt),
      };
      for (const f of extraFields) {
        const val = p.customData?.[f.key];
        base[f.label] = Array.isArray(val) ? val.join(", ") : val ?? "";
      }
      return base;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DanhMucSanPham");
    XLSX.writeFile(
      wb,
      `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleExportExcel = () => {
    exportCatalogToExcel(items, "fujimart-danh-muc-sp");
  };

  const handleExportSelected = () => {
    const selected = items.filter((p) => activeSelectedIds.has(p.id));
    if (selected.length === 0) return;
    exportCatalogToExcel(selected, "fujimart-danh-muc-sp-da-chon");
    showToast(`Đã xuất Excel ${selected.length} sản phẩm đã chọn`);
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="fuji-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F58220] to-[#DE6E12] text-white flex items-center justify-center shrink-0 shadow-md">
            <Package className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#2A1A10] tracking-tight">
              Danh mục Sản phẩm (Master Data)
            </h1>
            <p className="text-xs sm:text-sm text-[#6B5344] mt-0.5">
              Lưu trữ mã vạch gốc, ảnh WebP, vị trí sơ đồ 2D & tự động đồng bộ Offline cho điện thoại quét mã
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin?tab=CATALOG"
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
            onClick={handleOpenCreate}
            className="fuji-btn-primary text-xs sm:text-sm px-4 py-2.5 min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>+ Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadAll(query, filterSupplierId, filterZoneId);
        }}
        className="fuji-card p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
      >
        <div className="sm:col-span-5 relative">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo Mã vạch, Tên SP, Mã nội bộ..."
            className="fuji-input pr-10"
          />
          <Search className="w-4 h-4 text-[#6B5344] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        <select
          value={filterSupplierId}
          onChange={(e) => {
            const val = e.target.value;
            setFilterSupplierId(val);
            void loadAll(query, val, filterZoneId);
          }}
          className="fuji-input sm:col-span-3"
        >
          <option value="">-- Tất cả Nhà cung cấp --</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code ? `[${s.code}] ` : ""}
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={filterZoneId}
          onChange={(e) => {
            const val = e.target.value;
            setFilterZoneId(val);
            void loadAll(query, filterSupplierId, val);
          }}
          className="fuji-input sm:col-span-2"
        >
          <option value="">-- Tất cả Vị trí 2D --</option>
          {mapBlocks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="fuji-btn-wood sm:col-span-2 min-h-[46px] text-sm"
        >
          <Search className="w-4 h-4 text-[#F58220]" />
          <span>Tìm kiếm</span>
        </button>
      </form>

      {/* Form Thêm / Sửa Sản phẩm */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="fuji-card p-4 sm:p-6 border-2 border-[#F58220]/70 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6D5C3]">
            <h2 className="text-base sm:text-lg font-extrabold text-[#2A1A10]">
              {editingId ? "Cập nhật Sản phẩm" : "Thêm Sản phẩm mới vào Danh mục"}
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

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Mã vạch (Barcode) *
              </span>
              <input
                required
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="VD: 8934673100123"
                className="fuji-input font-mono font-bold text-base"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Tên sản phẩm (không bắt buộc)
              </span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Có thể để trống nếu chỉ nhập mã..."
                className="fuji-input"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Mã nội bộ (SKU)
              </span>
              <input
                value={form.internalCode}
                onChange={(e) =>
                  setForm({ ...form, internalCode: e.target.value })
                }
                placeholder="VD: SP-001"
                className="fuji-input font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Nhà cung cấp
              </span>
              <select
                value={form.supplierId}
                onChange={(e) => handleSupplierChange(e.target.value)}
                className="fuji-input"
              >
                <option value="">-- Chọn Nhà cung cấp --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `[${s.code}] ` : ""}
                    {s.name} (báo trước {s.alertDaysBefore}d)
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Phương án xử lý mặc định
              </span>
              <select
                value={form.defaultHandlingRuleId}
                onChange={(e) =>
                  setForm({ ...form, defaultHandlingRuleId: e.target.value })
                }
                className="fuji-input"
              >
                <option value="">-- Chọn phương án --</option>
                {rules.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-xs font-bold text-[#2A1A10] uppercase block">
                Báo date trước thu (ngày)
              </span>
              <NumberStepper
                value={form.alertDaysBefore}
                min={0}
                onChange={(n) => setForm({ ...form, alertDaysBefore: n })}
              />
            </div>
          </div>

          {/* Quy tắc thu hàng khỏi quầy (1 chạm) */}
          <div className="p-3.5 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#2A1A10] uppercase">
                Thu hàng khỏi quầy trước HSD
              </span>
              <span className="text-[11px] text-[#6B5344]">
                Mặc định theo nhóm vòng đời sản phẩm hoặc kế thừa NCC
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, pullDaysBefore: null })}
                className={cn(
                  "px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer",
                  form.pullDaysBefore === null
                    ? "bg-[#2C1D14] border-[#2C1D14] text-white shadow-sm"
                    : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFFBF5]"
                )}
              >
                Theo NCC
                {(() => {
                  const sup = suppliers.find((s) => s.id === form.supplierId);
                  return sup && typeof sup.pullDaysBefore === "number"
                    ? ` (-${sup.pullDaysBefore}d)`
                    : "";
                })()}
              </button>

              {PULL_PRESET_OPTIONS.map((opt) => {
                const active = form.pullDaysBefore === opt.days;
                const compactHint =
                  opt.days === 1
                    ? "<30d"
                    : opt.days === 2
                      ? "30–45d"
                      : opt.days === 3
                        ? ">45d"
                        : "dài ngày";
                return (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setForm({ ...form, pullDaysBefore: opt.days })}
                    className={cn(
                      "px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer",
                      active
                        ? "bg-[#F58220] border-[#F58220] text-white shadow-sm ring-2 ring-[#F58220]/30"
                        : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFFBF5]"
                    )}
                  >
                    {opt.shortLabel} ({compactHint})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ảnh WebP */}
          <div className="p-3.5 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] space-y-2.5">
            <div className="text-xs font-bold text-[#2A1A10] uppercase">
              Ảnh sản phẩm (tự nén WebP siêu nhẹ)
            </div>
            <input
              ref={imageFileRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImagePicked}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-3">
              {form.imageData ? (
                <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#D9C3AC] bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.imageData}
                    alt="Xem trước"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-xl border border-dashed border-[#C9AF95] bg-white flex items-center justify-center text-[#6B5344]">
                  <ImageIcon className="w-7 h-7 opacity-50" />
                </div>
              )}

              <button
                type="button"
                disabled={compressing}
                onClick={() => imageFileRef.current?.click()}
                className="fuji-btn-wood text-xs sm:text-sm min-h-[44px]"
              >
                <Camera className="w-4 h-4 text-[#F58220]" />
                <span>
                  {compressing ? "Đang nén WebP..." : "Chụp / Chọn ảnh"}
                </span>
              </button>

              {form.imageData && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, imageData: "" })}
                  className="px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                >
                  Xoá ảnh
                </button>
              )}
            </div>
          </div>

          {/* Vị trí trên Sơ đồ 2D */}
          <div className="p-3.5 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#2A1A10] uppercase">
              <MapPin className="w-4 h-4 text-[#F58220]" />
              <span>Vị trí trưng bày trên Sơ đồ 2D (chọn nhiều tủ/kệ)</span>
            </div>
            {mapBlocks.length === 0 ? (
              <div className="text-xs text-[#6B5344]">
                Chưa có tủ/kệ trên Sơ đồ 2D. Vào mục Sơ đồ 2D để thiết lập mặt bằng.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {mapBlocks.map((block) => {
                  const active = form.mapZoneIds.includes(block.id);
                  return (
                    <button
                      key={block.id}
                      type="button"
                      onClick={() => {
                        const next = active
                          ? form.mapZoneIds.filter((id) => id !== block.id)
                          : [...form.mapZoneIds, block.id];
                        setForm({ ...form, mapZoneIds: next });
                      }}
                      className={cn(
                        "inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all",
                        active
                          ? "text-white shadow-sm ring-2 ring-offset-1 ring-[#F58220]"
                          : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFFBF5]"
                      )}
                      style={
                        active
                          ? {
                              backgroundColor: block.color,
                              borderColor: block.color,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/70"
                        style={{ backgroundColor: block.color }}
                      />
                      <span>{block.label}</span>
                      {active && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Các cột động scope=CATALOG */}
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
                    mapBlocks={mapBlocks}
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
              <span>{saving ? "Đang lưu..." : "Lưu sản phẩm"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Thống kê nhẹ */}
      <div className="flex items-center justify-between px-1 text-xs sm:text-sm text-[#E6D5C3] font-semibold">
        <span>
          Hiển thị <strong className="text-[#F58220]">{items.length}</strong>{" "}
          sản phẩm trong Danh mục
        </span>
        <span className="hidden sm:inline text-[#E6D5C3]/75">
          Đã tự động lưu cache Offline khi tải xong
        </span>
      </div>

      {loading ? (
        <FujiPageLoader message="Đang tải Danh mục sản phẩm..." />
      ) : (
        <>
          {/* Desktop Table */}
          <FujiTableShell
            pagination={paginationProps}
            className="hidden md:block"
          >
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF3E8] border-b border-[#E6D5C3] text-xs text-[#6B5344] uppercase font-bold">
                <tr>
                  <th className="px-3 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectPage}
                      aria-label="Chọn tất cả trên trang này"
                      className="w-4 h-4 accent-[#F58220] cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">Ảnh</th>
                  <th className="px-4 py-3">Mã vạch (Barcode)</th>
                  <th className="px-4 py-3">Tên sản phẩm</th>
                  <th className="px-4 py-3">Mã nội bộ</th>
                  <th className="px-4 py-3">Nhà cung cấp</th>
                  <th className="px-4 py-3">Vị trí Sơ đồ 2D</th>
                  <th className="px-4 py-3">Thu & Xử lý</th>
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
                  colSpan={9 + visibleExtraTableFields.length}
                  className="px-4 py-10 text-center text-[#6B5344]"
                >
                  Chưa có sản phẩm nào. Hãy bấm <strong>Dán / Nhập Excel</strong> hoặc{" "}
                  <strong>+ Thêm sản phẩm</strong>.
                </td>
              </tr>
            ) : (
              pagination.paginatedItems.map((p) => {
                const zones = normalizeZoneIds(p);
                const isSelected = activeSelectedIds.has(p.id);
                return (
                  <tr
                    key={p.id}
                    className={cn(
                      "transition-colors",
                      isSelected ? "bg-[#FFF3E3]" : "hover:bg-[#FAF3E8]/60"
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(p.id)}
                        aria-label={`Chọn ${p.barcode}`}
                        className="w-4 h-4 accent-[#F58220] cursor-pointer"
                      />
                    </td>

                    <td className="px-4 py-2.5">
                      {p.imageData ? (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedProduct({
                              src: p.imageData!,
                              barcode: p.barcode,
                              name: p.name,
                            })
                          }
                          className="group relative w-12 h-12 rounded-xl overflow-hidden border border-[#D9C3AC] bg-white shrink-0"
                          title="Bấm phóng to ảnh"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.imageData}
                            alt={p.name || p.barcode}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <span className="absolute bottom-0.5 right-0.5 p-0.5 rounded bg-black/60 text-white">
                            <ZoomIn className="w-3 h-3" />
                          </span>
                        </button>
                      ) : (
                        <div className="w-12 h-12 rounded-xl border border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex items-center justify-center text-[#6B5344]/50">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="font-mono text-base font-black text-[#2A1A10] tracking-tight">
                        {p.barcode}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      {p.name ? (
                        <span className="font-semibold text-[#2A1A10]">
                          {p.name}
                        </span>
                      ) : (
                        <span className="text-xs italic text-[#6B5344]/75">
                          Chưa đặt tên
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs text-[#6B5344]">
                      {p.internalCode || "—"}
                    </td>

                    <td className="px-4 py-3">
                      {p.supplier || p.supplierName ? (
                        <div>
                          {p.supplier?.code && (
                            <span className="font-mono text-xs font-bold text-[#B45309] mr-1.5">
                              [{p.supplier.code}]
                            </span>
                          )}
                          <span className="font-medium text-[#2A1A10]">
                            {p.supplier?.name ?? p.supplierName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#6B5344]/60">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {zones.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {zones.map((zId) => {
                            const block = mapBlocks.find((b) => b.id === zId);
                            return (
                              <span
                                key={zId}
                                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold text-white shadow-xs"
                                style={{
                                  backgroundColor: block?.color || "#F58220",
                                }}
                              >
                                {block?.label || zId}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-[#6B5344]/60">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border",
                            p.pullDaysBefore !== null && p.pullDaysBefore !== undefined
                              ? "bg-orange-50 border-orange-300 text-orange-800"
                              : "bg-[#FAF3E8] border-[#D9C3AC] text-[#6B5344]"
                          )}
                          title={
                            p.pullDaysBefore !== null && p.pullDaysBefore !== undefined
                              ? "Quy tắc thu hàng riêng của SP"
                              : "Kế thừa từ NCC / mặc định"
                          }
                        >
                          -{p.pullDaysBefore ?? p.supplier?.pullDaysBefore ?? 1}d thu
                        </span>
                        {p.defaultHandlingRule && (
                          <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                            style={{
                              backgroundColor: p.defaultHandlingRule.color,
                            }}
                          >
                            {p.defaultHandlingRule.name}
                          </span>
                        )}
                      </div>
                    </td>

                    {visibleExtraTableFields.map((f) => (
                      <td key={f.id} className="px-4 py-3">
                        <DynamicFieldDisplay
                          field={f}
                          value={p.customData?.[f.key]}
                          mapBlocks={mapBlocks}
                          compact
                        />
                      </td>
                    ))}

                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleEdit(p)}
                        className="p-2 rounded-xl text-[#6B5344] hover:text-[#F58220] hover:bg-[#FAF3E8]"
                        title="Sửa sản phẩm"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p)}
                        className="p-2 rounded-xl text-[#6B5344] hover:text-red-600 hover:bg-red-50 ml-1"
                        title="Xoá sản phẩm"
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

      {/* Mobile Touch Cards */}
      <div className="md:hidden space-y-3">
        {pagination.totalItems > 0 && (
          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} compact />
          </div>
        )}

        {pagination.paginatedItems.length === 0 ? (
          <div className="fuji-card p-6 text-center text-sm text-[#6B5344]">
            Chưa có sản phẩm nào. Bấm <strong>Dán / Nhập Excel</strong> hoặc{" "}
            <strong>+ Thêm sản phẩm</strong>.
          </div>
        ) : (
          pagination.paginatedItems.map((p) => {
            const zones = normalizeZoneIds(p);
            const isSelected = activeSelectedIds.has(p.id);
            return (
              <div
                key={p.id}
                className={cn(
                  "fuji-card p-4 space-y-3",
                  isSelected && "ring-2 ring-[#F58220] bg-[#FFF3E3]"
                )}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectOne(p.id)}
                    aria-label={`Chọn ${p.barcode}`}
                    className="w-5 h-5 mt-1 accent-[#F58220] shrink-0 cursor-pointer"
                  />
                  {p.imageData ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedProduct({
                          src: p.imageData!,
                          barcode: p.barcode,
                          name: p.name,
                        })
                      }
                      className="relative w-16 h-16 rounded-2xl overflow-hidden border border-[#D9C3AC] bg-white shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.imageData}
                        alt={p.name || p.barcode}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-16 h-16 rounded-2xl border border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex items-center justify-center text-[#6B5344]/50 shrink-0">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-lg font-black text-[#2A1A10] tracking-tight break-all">
                      {p.barcode}
                    </div>
                    <div className="text-sm font-semibold text-[#6B5344] mt-0.5 truncate">
                      {p.name || "Chưa đặt tên sản phẩm"}
                    </div>
                    {p.internalCode && (
                      <div className="text-xs font-mono text-[#6B5344]/85 mt-0.5">
                        SKU: {p.internalCode}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 items-center text-xs">
                  {(p.supplier || p.supplierName) && (
                    <span className="px-2.5 py-1 rounded-full bg-[#FAF3E8] border border-[#E6D5C3] font-bold text-[#2A1A10]">
                      NCC: {p.supplier?.code ? `[${p.supplier.code}] ` : ""}
                      {p.supplier?.name ?? p.supplierName}
                    </span>
                  )}

                  {p.defaultHandlingRule && (
                    <span
                      className="px-2.5 py-1 rounded-full font-bold text-white"
                      style={{ backgroundColor: p.defaultHandlingRule.color }}
                    >
                      {p.defaultHandlingRule.name}
                    </span>
                  )}

                  <span
                    className={cn(
                      "px-2.5 py-1 rounded-full font-bold border",
                      p.pullDaysBefore !== null && p.pullDaysBefore !== undefined
                        ? "bg-orange-50 border-orange-300 text-orange-800"
                        : "bg-[#FAF3E8] border-[#D9C3AC] text-[#6B5344]"
                    )}
                  >
                    -{p.pullDaysBefore ?? p.supplier?.pullDaysBefore ?? 1}d thu
                  </span>

                  {zones.map((zId) => {
                    const block = mapBlocks.find((b) => b.id === zId);
                    return (
                      <span
                        key={zId}
                        className="px-2.5 py-1 rounded-full font-bold text-white"
                        style={{ backgroundColor: block?.color || "#F58220" }}
                      >
                        {block?.label || zId}
                      </span>
                    );
                  })}
                </div>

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
                            value={p.customData?.[f.key]}
                            mapBlocks={mapBlocks}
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
                    onClick={() => handleEdit(p)}
                    className="fuji-btn-wood min-h-[44px] text-xs"
                  >
                    <Pencil className="w-4 h-4 text-[#F58220]" />
                    <span>Sửa thông tin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 text-red-700 font-bold text-xs"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Xoá SP</span>
                  </button>
                </div>
              </div>
            );
          })
        )}

        {pagination.totalItems > 0 && (
          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} compact />
          </div>
        )}
      </div>
        </>
      )}

      {/* Floating Bulk Action Bar */}
      <FujiBulkActionBar
        selectedCount={activeSelectedIds.size}
        totalOnPage={pagination.paginatedItems.length}
        onSelectAllPage={!allPageSelected ? selectAllOnPage : undefined}
        onClear={clearSelection}
      >
        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => setShowBulkAssign((v) => !v)}
          className="fuji-btn-primary text-xs sm:text-sm px-3.5 py-2 min-h-[40px]"
        >
          <Layers className="w-4 h-4" />
          <span>Gán nhanh hàng loạt</span>
        </button>

        <button
          type="button"
          disabled={bulkBusy}
          onClick={handleExportSelected}
          className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2 min-h-[40px]"
        >
          <Download className="w-4 h-4 text-[#5CC438]" />
          <span>Xuất Excel đã chọn</span>
        </button>

        <button
          type="button"
          disabled={bulkBusy}
          onClick={() => void handleBulkDelete()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm px-3.5 py-2 min-h-[40px] shadow-sm disabled:opacity-50"
        >
          <Trash2 className="w-4 h-4" />
          <span>Đưa vào Thùng rác</span>
        </button>
      </FujiBulkActionBar>

      {/* Modal Gán nhanh hàng loạt */}
      {showBulkAssign && activeSelectedIds.size > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowBulkAssign(false)}
        >
          <form
            onSubmit={handleBulkAssignSubmit}
            onClick={(e) => e.stopPropagation()}
            className="fuji-card w-full max-w-xl p-5 space-y-4 border-2 border-[#F58220] max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6D5C3]">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#2A1A10]">
                  Gán nhanh hàng loạt ({activeSelectedIds.size} sản phẩm)
                </h3>
                <p className="text-xs text-[#6B5344]">
                  Chỉ cập nhật các mục bạn chọn thay đổi; các mục khác giữ nguyên
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkAssign(false)}
                className="p-2 rounded-xl text-[#6B5344] hover:bg-[#FAF3E8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-[#2A1A10] uppercase">
                  Nhà cung cấp
                </span>
                <select
                  value={bulkSupplierId}
                  onChange={(e) => setBulkSupplierId(e.target.value)}
                  className="fuji-input text-sm"
                >
                  <option value="">-- Không thay đổi --</option>
                  <option value="__CLEAR__">-- Bỏ gán Nhà cung cấp --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `[${s.code}] ` : ""}
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-bold text-[#2A1A10] uppercase">
                  Phương án xử lý mặc định
                </span>
                <select
                  value={bulkRuleId}
                  onChange={(e) => setBulkRuleId(e.target.value)}
                  className="fuji-input text-sm"
                >
                  <option value="">-- Không thay đổi --</option>
                  <option value="__CLEAR__">-- Bỏ gán phương án --</option>
                  {rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Ngày thu hàng */}
            <div className="p-3 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] space-y-2">
              <span className="text-xs font-bold text-[#2A1A10] uppercase block">
                Ngày thu hàng trước HSD
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBulkPullDays("KEEP")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer",
                    bulkPullDays === "KEEP"
                      ? "bg-[#2C1D14] border-[#2C1D14] text-white"
                      : "bg-white border-[#D9C3AC] text-[#2A1A10]"
                  )}
                >
                  Không đổi
                </button>
                <button
                  type="button"
                  onClick={() => setBulkPullDays("INHERIT")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer",
                    bulkPullDays === "INHERIT"
                      ? "bg-[#2C1D14] border-[#2C1D14] text-white"
                      : "bg-white border-[#D9C3AC] text-[#2A1A10]"
                  )}
                >
                  Theo NCC
                </button>
                {PULL_PRESET_OPTIONS.map((opt) => (
                  <button
                    key={opt.days}
                    type="button"
                    onClick={() => setBulkPullDays(opt.days)}
                    className={cn(
                      "px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer",
                      bulkPullDays === opt.days
                        ? "bg-[#F58220] border-[#F58220] text-white"
                        : "bg-white border-[#D9C3AC] text-[#2A1A10]"
                    )}
                  >
                    -{opt.days}d
                  </button>
                ))}
              </div>
            </div>

            {/* Vị trí Sơ đồ 2D */}
            <div className="p-3 rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-[#2A1A10] uppercase cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkUpdateZones}
                  onChange={(e) => setBulkUpdateZones(e.target.checked)}
                  className="w-4 h-4 accent-[#F58220]"
                />
                <MapPin className="w-4 h-4 text-[#F58220]" />
                <span>Ghi đè Vị trí Sơ đồ 2D</span>
              </label>

              {mapBlocks.length === 0 ? (
                <div className="text-xs text-[#6B5344]">
                  Chưa có tủ/kệ trên Sơ đồ 2D.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {mapBlocks.map((block) => {
                    const active = bulkZoneIds.includes(block.id);
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => {
                          setBulkUpdateZones(true);
                          setBulkZoneIds((prev) =>
                            active
                              ? prev.filter((id) => id !== block.id)
                              : [...prev, block.id]
                          );
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all",
                          active
                            ? "text-white shadow-sm ring-2 ring-offset-1 ring-[#F58220]"
                            : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFFBF5]"
                        )}
                        style={
                          active
                            ? {
                                backgroundColor: block.color,
                                borderColor: block.color,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/70"
                          style={{ backgroundColor: block.color }}
                        />
                        <span>{block.label}</span>
                        {active && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6D5C3]">
              <button
                type="button"
                onClick={() => {
                  resetBulkAssignForm();
                  setShowBulkAssign(false);
                }}
                className="px-4 py-2 rounded-xl border border-[#D9C3AC] text-sm font-bold text-[#6B5344]"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={bulkBusy}
                className="fuji-btn-primary text-sm"
              >
                {bulkBusy
                  ? "Đang cập nhật..."
                  : `Áp dụng cho ${activeSelectedIds.size} SP`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lightbox phóng to ảnh */}
      {zoomedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setZoomedProduct(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedProduct(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedProduct.src}
            alt={zoomedProduct.name || zoomedProduct.barcode}
            className="max-w-full max-h-[78vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="mt-3 text-center text-white">
            <div className="font-mono text-lg font-black">
              {zoomedProduct.barcode}
            </div>
            {zoomedProduct.name && (
              <div className="text-sm text-white/80">{zoomedProduct.name}</div>
            )}
          </div>
        </div>
      )}

      {showPasteModal && (
        <SmartPasteModal
          entity="PRODUCT"
          targetFields={smartPasteTargetFields}
          onClose={() => setShowPasteModal(false)}
          onImported={() => loadAll()}
        />
      )}
    </div>
  );
}
