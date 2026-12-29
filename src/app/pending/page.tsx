"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Columns3,
  Download,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import * as XLSX from "xlsx";
import { DynamicFieldDisplay } from "@/components/fields/DynamicFieldDisplay";
import { FloorMapPreviewModal } from "@/components/map/FloorMapPreviewModal";
import {
  RuleCrudModal,
  StatusCrudModal,
  type HandlingRuleItem,
  type PendingStatusItem,
} from "@/components/pending/PendingMetaModals";
import type { FloorMapDto } from "@/components/scan/types";
import { useSettings } from "@/components/settings/SettingsContext";
import { FujiBulkActionBar } from "@/components/ui/FujiBulkActionBar";
import { FujiPageLoader } from "@/components/ui/FujiLoading";
import {
  FujiTableShell,
  useTablePagination,
} from "@/components/ui/FujiTableShell";
import {
  calcAlertDateInfo,
  cn,
  formatDate,
  formatDateTime,
  resolvePullDaysBefore,
  type PullRuleItem,
} from "@/lib/utils";

interface ProductOption {
  id: string;
  barcode: string;
  name: string | null;
  internalCode: string | null;
  imageData?: string | null;
  mapZoneId?: string | null;
  mapZoneIds?: unknown;
  supplierId?: string | null;
  supplierName?: string | null;
  supplier?: {
    id: string;
    name: string;
    supportsReturn: boolean;
    pullDaysBefore?: number | null;
    alertDaysBefore: number;
  } | null;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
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
    name: string | null;
    internalCode: string | null;
    imageData?: string | null;
    mapZoneId?: string | null;
    mapZoneIds?: unknown;
    pullDaysBefore?: number | null;
    alertDaysBefore: number;
    supplier: {
      id?: string;
      name: string;
      supportsReturn: boolean;
      pullDaysBefore?: number | null;
      alertDaysBefore: number;
    } | null;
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

function normalizeZoneIds(mapZoneIds: unknown, mapZoneId?: string | null): string[] {
  const list = Array.isArray(mapZoneIds)
    ? mapZoneIds.map((x) => String(x)).filter(Boolean)
    : [];
  if (mapZoneId && !list.includes(mapZoneId)) {
    list.unshift(mapZoneId);
  }
  return list;
}

export default function PendingPage() {
  const { settings, showToast } = useSettings();

  const [items, setItems] = useState<PendingItem[]>([]);
  const [statuses, setStatuses] = useState<PendingStatusItem[]>([]);
  const [rules, setRules] = useState<HandlingRuleItem[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [floorMap, setFloorMap] = useState<FloorMapDto | null>(null);

  const [filter, setFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState(false);

  const [zoomedImage, setZoomedImage] = useState<{ src: string; title: string } | null>(null);
  const [mapPreview, setMapPreview] = useState<{
    zoneIds: string[];
    product: { barcode: string; name?: string | null; imageData?: string | null };
  } | null>(null);

  const loadAll = useCallback(
    async (statusFilter = filter) => {
      setLoading(true);
      try {
        const [iRes, stRes, rRes, pRes, fRes, mRes] = await Promise.all([
          fetch(`/api/pending?status=${encodeURIComponent(statusFilter)}`, { cache: "no-store" }),
          fetch("/api/pending-statuses"),
          fetch("/api/handling-rules"),
          fetch("/api/products"),
          fetch("/api/custom-fields?scope=PENDING"),
          fetch("/api/floor-map"),
        ]);
        const [iData, stData, rData, pData, fData, mData] = await Promise.all([
          iRes.json(),
          stRes.json(),
          rRes.json(),
          pRes.json(),
          fRes.json(),
          mRes.json(),
        ]);
        if (iRes.ok) setItems(iData.items ?? []);
        if (stRes.ok) {
          const stList: PendingStatusItem[] = stData.items ?? [];
          setStatuses(stList);
          setBulkStatus((prev) => prev || stList[0]?.code || "");
        }
        if (rRes.ok) setRules(rData.items ?? []);
        if (pRes.ok) setProducts(pData.items ?? []);
        if (fRes.ok) setFields(fData.items ?? []);
        if (mRes.ok) setFloorMap(mData.map ?? null);
      } catch {
        showToast("Không thể tải Hàng chờ xử lý", undefined, { isError: true });
      } finally {
        setLoading(false);
      }
    },
    [filter, showToast]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll(filter);
    });
    return () => {
      active = false;
    };
  }, [filter, loadAll]);

  const productMap = useMemo(() => {
    const map = new Map<string, ProductOption>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const mapBlocks = useMemo(() => floorMap?.blocks ?? [], [floorMap]);
  const blockMap = useMemo(() => {
    const m = new Map<string, { id: string; label: string; color: string }>();
    for (const b of mapBlocks) m.set(b.id, b);
    return m;
  }, [mapBlocks]);

  const supplierOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of items) {
      const fullProd = productMap.get(item.productId);
      const supName =
        item.product.supplier?.name ??
        fullProd?.supplier?.name ??
        fullProd?.supplierName ??
        "";
      if (supName) names.add(supName);
    }
    for (const p of products) {
      const supName = p.supplier?.name ?? p.supplierName ?? "";
      if (supName) names.add(supName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "vi"));
  }, [items, products, productMap]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const fullProd = productMap.get(item.productId);
      const supName =
        item.product.supplier?.name ??
        fullProd?.supplier?.name ??
        fullProd?.supplierName ??
        "";
      if (supplierFilter && supName !== supplierFilter) return false;
      if (q) {
        const match =
          item.product.barcode.toLowerCase().includes(q) ||
          (item.product.name ?? "").toLowerCase().includes(q) ||
          (item.product.internalCode ?? "").toLowerCase().includes(q) ||
          (item.note ?? "").toLowerCase().includes(q) ||
          supName.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [items, productMap, supplierFilter, query]);

  const pagination = useTablePagination(filteredItems, "pending", 20);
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

  const filteredIdSet = useMemo(
    () => new Set(filteredItems.map((i) => i.id)),
    [filteredItems]
  );

  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => filteredIdSet.has(id)),
    [selectedIds, filteredIdSet]
  );

  const pageIds = useMemo(
    () => pagination.paginatedItems.map((i) => i.id),
    [pagination.paginatedItems]
  );

  const allPageSelected =
    pageIds.length > 0 && pageIds.every((id) => activeSelectedIds.includes(id));

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllOnPage = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const extraFields = useMemo(
    () => fields.filter((f) => !f.isSystem),
    [fields]
  );

  const visibleFields = useMemo(
    () => extraFields.filter((f) => f.showInTable),
    [extraFields]
  );

  const pullRules = useMemo(
    () =>
      Array.isArray(settings.extra?.pullRules)
        ? (settings.extra.pullRules as PullRuleItem[])
        : null,
    [settings.extra]
  );

  const defaultPullDays = useMemo(
    () =>
      typeof settings.extra?.defaultPullDays === "number"
        ? settings.extra.defaultPullDays
        : 1,
    [settings.extra]
  );

  const getItemAlertInfo = useCallback(
    (item: PendingItem) => {
      const fullProd = productMap.get(item.productId);
      const alertDays =
        item.product.supplier?.alertDaysBefore ??
        item.product.alertDaysBefore ??
        settings.defaultAlertDays;
      const { days: pullDays } = resolvePullDaysBefore({
        expDate: item.expDate,
        productPullDays: item.product.pullDaysBefore ?? fullProd?.pullDaysBefore,
        supplierPullDays:
          item.product.supplier?.pullDaysBefore ?? fullProd?.supplier?.pullDaysBefore,
        pullRules,
        defaultPullDays,
      });
      return calcAlertDateInfo(item.expDate, alertDays, pullDays);
    },
    [productMap, settings.defaultAlertDays, pullRules, defaultPullDays]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/pending/${editingId}` : "/api/pending";
    const method = editingId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      showToast(
        editingId ? "Đã cập nhật hàng chờ xử lý" : "Đã thêm vào hàng chờ xử lý",
        data.auditLogId
      );
      await loadAll();
    } else {
      showToast(data.error || "Không thể lưu mục chờ xử lý", undefined, { isError: true });
    }
  };

  const handleEdit = (item: PendingItem) => {
    setEditingId(item.id);
    const customStrings: Record<string, string> = {};
    for (const f of extraFields) customStrings[f.key] = String(item.customData?.[f.key] ?? "");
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

  const getStatusObj = (code: string) =>
    statuses.find((s) => s.code === code) ?? {
      label: code,
      color: "#64748b",
    };

  const updateInlineStatus = async (item: PendingItem, status: string) => {
    try {
      const res = await fetch(`/api/pending/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Không thể đổi trạng thái", undefined, { isError: true });
        return;
      }
      const stLabel = getStatusObj(status).label;
      showToast(
        `Đã chuyển ${item.product.barcode} → ${stLabel}`,
        data.auditLogId
      );
      await loadAll();
    } catch {
      showToast("Lỗi kết nối khi đổi trạng thái", undefined, { isError: true });
    }
  };

  const handleBulkStatusApply = async () => {
    if (activeSelectedIds.length === 0 || !bulkStatus) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        activeSelectedIds.map(async (id) => {
          const res = await fetch(`/api/pending/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: bulkStatus }),
          });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      const stLabel = getStatusObj(bulkStatus).label;
      setSelectedIds([]);
      showToast(`Đã đổi trạng thái ${okCount}/${activeSelectedIds.length} mục → ${stLabel}`);
      await loadAll();
    } catch {
      showToast("Lỗi khi đổi trạng thái hàng loạt", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Đưa mục hàng chờ xử lý này vào Thùng rác?")) return;
    const res = await fetch(`/api/pending/${id}`, { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("fuji-trash-updated"));
      showToast("Đã đưa mục hàng chờ vào Thùng rác");
      await loadAll();
    }
  };

  const handleBulkDelete = async () => {
    if (activeSelectedIds.length === 0) return;
    if (
      !confirm(
        `Đưa ${activeSelectedIds.length} mục hàng chờ đã chọn vào Thùng rác?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        activeSelectedIds.map(async (id) => {
          const res = await fetch(`/api/pending/${id}`, { method: "DELETE" });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      window.dispatchEvent(new Event("fuji-trash-updated"));
      setSelectedIds([]);
      showToast(`Đã đưa ${okCount}/${activeSelectedIds.length} mục vào Thùng rác`);
      await loadAll();
    } catch {
      showToast("Lỗi khi đưa vào Thùng rác", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const exportPendingToExcel = (source: PendingItem[], filenamePrefix: string) => {
    const rows = source.map((item) => {
      const fullProd = productMap.get(item.productId);
      const supName =
        item.product.supplier?.name ??
        fullProd?.supplier?.name ??
        fullProd?.supplierName ??
        "";
      const alertInfo = getItemAlertInfo(item);
      const zoneLabels = normalizeZoneIds(
        item.product.mapZoneIds ?? fullProd?.mapZoneIds,
        item.product.mapZoneId ?? fullProd?.mapZoneId
      )
        .map((zId) => blockMap.get(zId)?.label || zId)
        .join(", ");

      const base: Record<string, unknown> = {
        "Mã vạch": item.product.barcode,
        "Tên SP": item.product.name?.trim() || "Chưa đặt tên",
        "Nhà cung cấp": supName,
        "Vị trí Sơ đồ 2D": zoneLabels,
        "HSD": formatDate(item.expDate),
        "Ngày thu khỏi quầy": alertInfo.pullDateFormatted,
        "Ngày báo date": alertInfo.alertDateFormatted,
        "SL thu": item.quantity,
        "Phương án": item.handlingRule?.name ?? "",
        "Trạng thái": getStatusObj(item.status).label,
        "Ghi chú": item.note ?? "",
        "Thu lúc": formatDateTime(item.pulledAt),
      };
      for (const f of extraFields) base[f.label] = item.customData?.[f.key] ?? "";
      return base;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "HangChoXuLy");
    XLSX.writeFile(wb, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(`Đã xuất Excel ${source.length} mục hàng chờ`);
  };

  const handleExportExcel = () => {
    const source =
      activeSelectedIds.length > 0
        ? filteredItems.filter((i) => activeSelectedIds.includes(i.id))
        : filteredItems;
    exportPendingToExcel(source, "freshscan-hang-cho-xu-ly");
  };

  const handleExportSelected = () => {
    const source = filteredItems.filter((i) => activeSelectedIds.includes(i.id));
    if (source.length === 0) return;
    exportPendingToExcel(source, "freshscan-hang-cho-xu-ly-da-chon");
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#FDF6EC] tracking-tight">
            Hàng chờ xử lý
          </h1>
          <p className="text-xs sm:text-sm text-[#E6D5C3]/85 mt-0.5">
            Theo dõi hàng đã thu khỏi kệ — đổi trạng thái 1 chạm kèm hoàn tác 8 giây
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowStatusModal(true)}
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Tag className="w-4 h-4 text-[#F58220]" />
            <span>QL Trạng thái</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRuleModal(true)}
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#5CC438]" />
            <span>QL Phương án</span>
          </button>

          <Link
            href="/admin?tab=PENDING"
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Columns3 className="w-4 h-4 text-[#5CC438]" />
            <span>Quản lý cột ({fields.length})</span>
          </Link>

          <button
            type="button"
            onClick={handleExportExcel}
            className="fuji-btn-green text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Download className="w-4 h-4" />
            <span>Xuất Excel</span>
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
            className="fuji-btn-primary text-xs sm:text-sm px-4 py-2.5 min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm SP chờ</span>
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="fuji-card p-4 space-y-3">
        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={cn(
              "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
              filter === "ALL"
                ? "bg-[#3A261B] text-[#FDF6EC] border-[#3A261B] shadow-xs"
                : "bg-[#FAF3E8] text-[#2A1A10] border-[#E6D5C3] hover:bg-[#EFE2D0]"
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
                "px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                filter === st.code
                  ? "text-white border-transparent shadow-xs"
                  : "bg-[#FAF3E8] text-[#2A1A10] border-[#E6D5C3] hover:bg-[#EFE2D0]"
              )}
              style={filter === st.code ? { backgroundColor: st.color } : undefined}
            >
              {st.label}
            </button>
          ))}
        </div>

        {/* Search + Supplier Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B5344] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm Mã vạch, Tên SP, Ghi chú..."
              className="fuji-input pl-9 min-h-[42px] text-sm"
            />
          </div>

          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="fuji-input min-h-[42px] text-sm"
          >
            <option value="">Tất cả Nhà cung cấp</option>
            {supplierOptions.map((name) => (
              <option key={name} value={name}>
                NCC: {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add / Edit Pending Item Form */}
      {showForm && (
        <form onSubmit={handleSave} className="fuji-card p-5 space-y-3 border-2 border-[#F58220]">
          <div className="font-bold text-base text-[#2A1A10]">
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
              className="fuji-input sm:col-span-2"
            >
              <option value="">-- Chọn sản phẩm * --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.barcode}] {p.name?.trim() || "Chưa đặt tên"}
                </option>
              ))}
            </select>

            <input
              required
              type="date"
              value={form.expDate}
              onChange={(e) => setForm({ ...form, expDate: e.target.value })}
              className="fuji-input"
            />

            <input
              required
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
              placeholder="Số lượng *"
              className="fuji-input"
            />

            <select
              value={form.handlingRuleId}
              onChange={(e) => setForm({ ...form, handlingRuleId: e.target.value })}
              className="fuji-input"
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
              className="fuji-input"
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
              className="fuji-input sm:col-span-3"
            />

            {extraFields.map((f) => (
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
                className="fuji-input"
              />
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
            <button type="submit" className="fuji-btn-primary text-sm min-h-[42px]">
              Lưu
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      {loading ? (
        <FujiPageLoader message="Đang tải hàng chờ xử lý..." />
      ) : (
      <FujiTableShell pagination={paginationProps}>
        <table className="w-full text-sm text-left">
          <thead className="bg-[#FAF3E8] border-b border-[#E6D5C3] text-xs text-[#6B5344] uppercase font-bold">
            <tr>
              <th className="px-3 py-3.5 w-10">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectPage}
                  aria-label="Chọn tất cả trên trang này"
                  className="w-4 h-4 accent-[#F58220] cursor-pointer"
                />
              </th>
              <th className="px-3 py-3.5">Ảnh</th>
              <th className="px-4 py-3.5 sticky left-0 bg-[#FAF3E8] z-10">
                Mã vạch / Tên SP
              </th>
              <th className="px-4 py-3.5">Vị trí 2D</th>
              <th className="px-4 py-3.5">HSD</th>
              <th className="px-4 py-3.5">Ngày thu / Báo date</th>
              <th className="px-4 py-3.5">SL thu</th>
              <th className="px-4 py-3.5">Nhà cung cấp</th>
              <th className="px-4 py-3.5">Phương án</th>
              <th className="px-4 py-3.5">Trạng thái</th>
              <th className="px-4 py-3.5">Ghi chú</th>
              {visibleFields.map((f) => (
                <th key={f.id} className="px-4 py-3.5 text-[#DE6E12]">
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-3.5">Thu lúc</th>
              <th className="px-4 py-3.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE2D0]">
            {pagination.paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={14 + visibleFields.length} className="px-4 py-12 text-center text-[#6B5344]">
                  Chưa có hàng chờ xử lý nào phù hợp.
                </td>
              </tr>
            ) : (
              pagination.paginatedItems.map((item) => {
                  const fullProd = productMap.get(item.productId);
                  const imageData = item.product.imageData ?? fullProd?.imageData ?? null;
                  const zoneIds = normalizeZoneIds(
                    item.product.mapZoneIds ?? fullProd?.mapZoneIds,
                    item.product.mapZoneId ?? fullProd?.mapZoneId
                  );
                  const supName =
                    item.product.supplier?.name ??
                    fullProd?.supplier?.name ??
                    fullProd?.supplierName ??
                    "—";
                  const stObj = getStatusObj(item.status);
                  const alertInfo = getItemAlertInfo(item);
                  const isSelected = activeSelectedIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        "transition-colors",
                        isSelected ? "bg-[#FFF3E3]" : "hover:bg-[#FAF3E8]/70"
                      )}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Chọn ${item.product.barcode}`}
                          className="w-4 h-4 accent-[#F58220] cursor-pointer"
                        />
                      </td>

                      {/* WebP Thumbnail */}
                      <td className="px-3 py-3">
                        {imageData ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedImage({
                                src: imageData,
                                title: `${item.product.barcode} — ${item.product.name?.trim() || "Chưa đặt tên"}`,
                              })
                            }
                            className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#D9C3AC] bg-[#FAF3E8] group block"
                            title="Bấm phóng to ảnh"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imageData}
                              alt={item.product.name || item.product.barcode}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute bottom-0.5 right-0.5 p-0.5 rounded bg-black/60 text-white">
                              <ZoomIn className="w-2.5 h-2.5" />
                            </span>
                          </button>
                        ) : (
                          <div className="w-12 h-12 rounded-xl border border-dashed border-[#D9C3AC] bg-[#FAF3E8] flex items-center justify-center text-[#6B5344]/50">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                      </td>

                      {/* Barcode Primary + Name Subtitle */}
                      <td className="px-4 py-3 sticky left-0 bg-inherit z-10">
                        <div className="font-mono text-sm sm:text-base font-black text-[#2A1A10] tracking-tight">
                          {item.product.barcode}
                        </div>
                        <div className="text-xs font-semibold text-[#6B5344] max-w-[210px] truncate">
                          {item.product.name?.trim() ? item.product.name : "Chưa đặt tên"}
                        </div>
                      </td>

                      {/* 2D Map Preview */}
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setMapPreview({
                              zoneIds,
                              product: {
                                barcode: item.product.barcode,
                                name: item.product.name,
                                imageData,
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border border-[#F58220]/40 bg-[#FAF3E8] hover:bg-[#FFF0DC] text-[#DE6E12]"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {zoneIds.length > 0
                              ? zoneIds.map((z) => blockMap.get(z)?.label || z).join(", ")
                              : "Xem sơ đồ"}
                          </span>
                        </button>
                      </td>

                      <td className="px-4 py-3 font-bold text-[#2A1A10]">
                        {formatDate(item.expDate)}
                      </td>

                      <td className="px-4 py-3 text-xs space-y-0.5">
                        <div className="font-extrabold text-red-700">
                          Thu: {alertInfo.pullDateFormatted}
                        </div>
                        <div className="font-semibold text-amber-800">
                          Báo: {alertInfo.alertDateFormatted}
                        </div>
                      </td>

                      <td className="px-4 py-3 font-black text-base text-[#DE6E12]">
                        {item.quantity}
                      </td>

                      <td className="px-4 py-3 text-xs font-semibold text-[#2A1A10]">
                        {supName}
                      </td>

                      <td className="px-4 py-3">
                        {item.handlingRule ? (
                          <span
                            className="px-2.5 py-1 rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: item.handlingRule.color }}
                          >
                            {item.handlingRule.name}
                          </span>
                        ) : (
                          <span className="text-[#6B5344]/60 text-xs">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <select
                          value={item.status}
                          onChange={(e) => void updateInlineStatus(item, e.target.value)}
                          className="rounded-full px-3 py-1.5 text-xs font-bold text-white border-0 cursor-pointer shadow-xs"
                          style={{ backgroundColor: stObj.color }}
                        >
                          {statuses.map((st) => (
                            <option key={st.id} value={st.code} className="text-[#2A1A10] bg-white">
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3 text-xs text-[#6B5344]">
                        {item.note || "—"}
                      </td>

                      {visibleFields.map((f) => (
                        <td key={f.id} className="px-4 py-3">
                          <DynamicFieldDisplay
                            field={f}
                            value={item.customData?.[f.key]}
                            mapBlocks={mapBlocks}
                            compact
                          />
                        </td>
                      ))}

                      <td className="px-4 py-3 text-xs text-[#6B5344]">
                        {formatDateTime(item.pulledAt)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="p-2 rounded-xl border border-[#E6D5C3] bg-[#FAF3E8] text-[#2A1A10] hover:bg-[#EFE2D0]"
                            title="Sửa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="p-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                            title="Xoá"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
          </tbody>
        </table>
      </FujiTableShell>
      )}

      {/* Floating Bulk Action Bar */}
      <FujiBulkActionBar
        selectedCount={activeSelectedIds.length}
        totalOnPage={pagination.paginatedItems.length}
        onSelectAllPage={!allPageSelected ? selectAllOnPage : undefined}
        onClear={() => setSelectedIds([])}
      >
        <select
          value={bulkStatus}
          onChange={(e) => setBulkStatus(e.target.value)}
          className="rounded-xl bg-[#3B281C] border border-[#5A3E2D] text-[#FDF6EC] px-3 py-2 text-xs sm:text-sm font-semibold min-h-[40px]"
        >
          {statuses.map((st) => (
            <option key={st.id} value={st.code}>
              {st.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={bulkBusy || !bulkStatus}
          onClick={handleBulkStatusApply}
          className="fuji-btn-primary text-xs sm:text-sm px-3.5 py-2 min-h-[40px]"
        >
          {bulkBusy ? "Đang cập nhật..." : "Đổi trạng thái hàng loạt"}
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

      {mapPreview && (
        <FloorMapPreviewModal
          highlightZoneIds={mapPreview.zoneIds}
          product={mapPreview.product}
          floorMap={floorMap}
          onClose={() => setMapPreview(null)}
        />
      )}

      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomedImage.src}
            alt={zoomedImage.title}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
