"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArchiveRestore,
  CheckCircle2,
  Columns3,
  Download,
  Filter,
  MapPin,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import * as XLSX from "xlsx";
import { DynamicFieldDisplay } from "@/components/fields/DynamicFieldDisplay";
import { FloorMapPreviewModal } from "@/components/map/FloorMapPreviewModal";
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
  daysUntilExpiry,
  formatDate,
  formatDateTime,
  getExpiryBadge,
  resolvePullDaysBefore,
  type PullRuleItem,
} from "@/lib/utils";

interface SupplierRef {
  id: string;
  name: string;
  supportsReturn: boolean;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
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

interface BatchRef {
  id: string;
  mfgDate: string | null;
  expDate: string;
  quantity: number;
  status?: string;
  handlingRuleId?: string | null;
  handlingRule?: { id: string; name: string; color: string } | null;
}

interface ProductRow {
  id: string;
  barcode: string;
  internalCode: string | null;
  name: string | null;
  imageData?: string | null;
  supplierId: string | null;
  supplierName: string | null;
  supplier: SupplierRef | null;
  pullDaysBefore?: number | null;
  alertDaysBefore: number;
  defaultHandlingRuleId: string | null;
  defaultHandlingRule: { id: string; name: string; color: string } | null;
  mapZoneId?: string | null;
  mapZoneIds?: unknown;
  customData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  batches: BatchRef[];
}

interface RuleOption {
  id: string;
  name: string;
  color?: string;
}

type UrgencyFilter = "ALL" | "EXPIRED" | "DUE_TODAY" | "LTE_3" | "LTE_7";

const EMPTY_FORM = {
  barcode: "",
  name: "",
  internalCode: "",
  supplierId: "",
  supplierName: "",
  alertDaysBefore: 7,
  defaultHandlingRuleId: "",
  customData: {} as Record<string, string>,
};

function getProductZoneIds(p: ProductRow): string[] {
  const list = Array.isArray(p.mapZoneIds)
    ? p.mapZoneIds.map((x) => String(x)).filter(Boolean)
    : [];
  if (p.mapZoneId && !list.includes(p.mapZoneId)) {
    list.unshift(p.mapZoneId);
  }
  return list;
}

export default function ProductsPage() {
  const { settings, showToast } = useSettings();

  const [items, setItems] = useState<ProductRow[]>([]);
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [rules, setRules] = useState<RuleOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRef[]>([]);
  const [floorMap, setFloorMap] = useState<FloorMapDto | null>(null);

  const [query, setQuery] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("ALL");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [ruleFilter, setRuleFilter] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState<string | null>(null);

  const [zoomedImage, setZoomedImage] = useState<{ src: string; title: string } | null>(null);
  const [mapPreview, setMapPreview] = useState<{
    zoneIds: string[];
    product: { barcode: string; name?: string | null; imageData?: string | null };
  } | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, fRes, rRes, sRes, mRes] = await Promise.all([
        fetch("/api/products?hasActiveBatches=true", { cache: "no-store" }),
        fetch("/api/custom-fields?scope=PRODUCT"),
        fetch("/api/handling-rules"),
        fetch("/api/suppliers"),
        fetch("/api/floor-map"),
      ]);
      const [pData, fData, rData, sData, mData] = await Promise.all([
        pRes.json(),
        fRes.json(),
        rRes.json(),
        sRes.json(),
        mRes.json(),
      ]);
      if (pRes.ok) {
        const rawItems: ProductRow[] = pData.items ?? [];
        setItems(rawItems.filter((p) => Array.isArray(p.batches) && p.batches.length > 0));
      }
      if (fRes.ok) setFields(fData.items ?? []);
      if (rRes.ok) setRules(rData.items ?? []);
      if (sRes.ok) setSuppliers(sData.items ?? []);
      if (mRes.ok) setFloorMap(mData.map ?? null);
    } catch {
      showToast("Không thể tải dữ liệu Theo dõi HSD", undefined, { isError: true });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const mapBlocks = useMemo(() => floorMap?.blocks ?? [], [floorMap]);
  const blockMap = useMemo(() => {
    const m = new Map<string, { id: string; label: string; color: string }>();
    for (const b of mapBlocks) m.set(b.id, b);
    return m;
  }, [mapBlocks]);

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

  const getProductPullAlert = useCallback(
    (p: ProductRow, batch: BatchRef) => {
      const alertDays =
        p.supplier?.alertDaysBefore ?? p.alertDaysBefore ?? settings.defaultAlertDays;
      const pullResolved = resolvePullDaysBefore({
        mfgDate: batch.mfgDate,
        expDate: batch.expDate,
        productPullDays: p.pullDaysBefore,
        supplierPullDays: p.supplier?.pullDaysBefore,
        pullRules,
        defaultPullDays,
      });
      const alertInfo = calcAlertDateInfo(batch.expDate, alertDays, pullResolved.days);
      return { alertDays, pullResolved, alertInfo };
    },
    [settings.defaultAlertDays, pullRules, defaultPullDays]
  );

  // Pre-filter by non-urgency filters to compute accurate urgency pill counts
  const baseFilteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      if (q) {
        const matchText =
          p.barcode.toLowerCase().includes(q) ||
          (p.name ?? "").toLowerCase().includes(q) ||
          (p.internalCode ?? "").toLowerCase().includes(q) ||
          (p.supplier?.name ?? p.supplierName ?? "").toLowerCase().includes(q);
        if (!matchText) return false;
      }

      if (supplierFilter) {
        const supName = p.supplier?.name ?? p.supplierName ?? "";
        if (p.supplierId !== supplierFilter && supName !== supplierFilter) {
          return false;
        }
      }

      if (zoneFilter) {
        const zones = getProductZoneIds(p);
        if (zoneFilter === "__NONE__") {
          if (zones.length > 0) return false;
        } else if (!zones.includes(zoneFilter)) {
          return false;
        }
      }

      if (ruleFilter) {
        const nearestRuleId = p.batches[0]?.handlingRuleId ?? p.defaultHandlingRuleId ?? "";
        if (ruleFilter === "__NONE__") {
          if (nearestRuleId) return false;
        } else if (nearestRuleId !== ruleFilter) {
          return false;
        }
      }

      return true;
    });
  }, [items, query, supplierFilter, zoneFilter, ruleFilter]);

  const urgencyCounts = useMemo(() => {
    let expired = 0;
    let dueToday = 0;
    let lte3 = 0;
    let lte7 = 0;
    for (const p of baseFilteredItems) {
      const nearest = p.batches[0];
      if (!nearest) continue;
      const daysLeft = daysUntilExpiry(nearest.expDate);
      const { alertInfo } = getProductPullAlert(p, nearest);
      if (daysLeft < 0) expired += 1;
      if (alertInfo.mustPullNow) dueToday += 1;
      if (daysLeft <= 3) lte3 += 1;
      if (daysLeft <= 7) lte7 += 1;
    }
    return {
      ALL: baseFilteredItems.length,
      EXPIRED: expired,
      DUE_TODAY: dueToday,
      LTE_3: lte3,
      LTE_7: lte7,
    };
  }, [baseFilteredItems, getProductPullAlert]);

  const filteredItems = useMemo(() => {
    if (urgencyFilter === "ALL") return baseFilteredItems;
    return baseFilteredItems.filter((p) => {
      const nearest = p.batches[0];
      if (!nearest) return false;
      const daysLeft = daysUntilExpiry(nearest.expDate);
      const { alertInfo } = getProductPullAlert(p, nearest);
      switch (urgencyFilter) {
        case "EXPIRED":
          return daysLeft < 0;
        case "DUE_TODAY":
          return alertInfo.mustPullNow;
        case "LTE_3":
          return daysLeft <= 3;
        case "LTE_7":
          return daysLeft <= 7;
        default:
          return true;
      }
    });
  }, [baseFilteredItems, urgencyFilter, getProductPullAlert]);

  const pagination = useTablePagination(filteredItems, "products", 20);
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
    () => pagination.paginatedItems.map((p) => p.id),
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

  const handleSupplierSelect = (supId: string) => {
    const sup = suppliers.find((s) => s.id === supId);
    setForm((prev) => ({
      ...prev,
      supplierId: supId,
      supplierName: sup?.name ?? prev.supplierName,
      alertDaysBefore: sup ? sup.alertDaysBefore : prev.alertDaysBefore,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingId ? `/api/products/${editingId}` : "/api/products";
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
      showToast(editingId ? "Đã cập nhật sản phẩm!" : "Đã thêm sản phẩm!");
      await loadAll();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || "Không thể lưu sản phẩm", undefined, { isError: true });
    }
  };

  const handleEdit = (p: ProductRow) => {
    setEditingId(p.id);
    const customStrings: Record<string, string> = {};
    for (const f of extraFields) customStrings[f.key] = String(p.customData?.[f.key] ?? "");
    setForm({
      barcode: p.barcode,
      name: p.name ?? "",
      internalCode: p.internalCode ?? "",
      supplierId: p.supplierId ?? "",
      supplierName: p.supplier?.name ?? p.supplierName ?? "",
      alertDaysBefore: p.supplier?.alertDaysBefore ?? p.alertDaysBefore,
      defaultHandlingRuleId: p.defaultHandlingRuleId ?? "",
      customData: customStrings,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Đưa sản phẩm và toàn bộ lô liên quan vào Thùng rác?")) return;
    const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
    if (res.ok) {
      window.dispatchEvent(new Event("fuji-trash-updated"));
      showToast("Đã đưa sản phẩm vào Thùng rác");
      await loadAll();
    }
  };

  const handleBulkDelete = async () => {
    if (activeSelectedIds.length === 0) return;
    if (
      !confirm(
        `Đưa ${activeSelectedIds.length} sản phẩm đã chọn (và các lô liên quan) vào Thùng rác?`
      )
    ) {
      return;
    }
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        activeSelectedIds.map(async (id) => {
          const res = await fetch(`/api/products/${id}`, { method: "DELETE" });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      window.dispatchEvent(new Event("fuji-trash-updated"));
      setSelectedIds([]);
      showToast(`Đã đưa ${okCount}/${activeSelectedIds.length} sản phẩm vào Thùng rác`);
      await loadAll();
    } catch {
      showToast("Lỗi khi đưa sản phẩm vào Thùng rác", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSoldOutBatch = async (p: ProductRow, batch: BatchRef) => {
    setBusyBatchId(batch.id);
    try {
      const res = await fetch(`/api/batches/${batch.id}/sold-out`, {
        method: "PATCH",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Không thể báo bán hết", undefined, { isError: true });
        return;
      }
      showToast(`Đã báo bán hết lô ${p.barcode}`, data.auditLogId);
      await loadAll();
    } catch {
      showToast("Lỗi kết nối khi báo bán hết", undefined, { isError: true });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handlePullBatch = async (p: ProductRow, batch: BatchRef) => {
    setBusyBatchId(batch.id);
    try {
      const res = await fetch(`/api/batches/${batch.id}/pull`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: batch.quantity }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "Không thể thu hàng", undefined, { isError: true });
        return;
      }
      showToast(
        `Đã thu ${batch.quantity} SP ${p.barcode} sang Hàng chờ xử lý`,
        data.auditLogId
      );
      await loadAll();
    } catch {
      showToast("Lỗi kết nối khi thu hàng", undefined, { isError: true });
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleBulkSoldOut = async () => {
    const targets = filteredItems.filter(
      (p) => activeSelectedIds.includes(p.id) && p.batches[0]
    );
    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        targets.map(async (p) => {
          const res = await fetch(`/api/batches/${p.batches[0].id}/sold-out`, {
            method: "PATCH",
          });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      setSelectedIds([]);
      showToast(`Đã báo bán hết ${okCount}/${targets.length} lô gần nhất`);
      await loadAll();
    } catch {
      showToast("Lỗi khi báo bán hết hàng loạt", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkPull = async () => {
    const targets = filteredItems.filter(
      (p) => activeSelectedIds.includes(p.id) && p.batches[0]
    );
    if (targets.length === 0) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(
        targets.map(async (p) => {
          const b = p.batches[0];
          const res = await fetch(`/api/batches/${b.id}/pull`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ quantity: b.quantity }),
          });
          return res.ok;
        })
      );
      const okCount = results.filter(Boolean).length;
      setSelectedIds([]);
      showToast(`Đã thu ${okCount}/${targets.length} lô sang Hàng chờ xử lý`);
      await loadAll();
    } catch {
      showToast("Lỗi khi thu hàng loạt", undefined, { isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  const exportRowsToExcel = (sourceItems: ProductRow[], filenamePrefix: string) => {
    const rows = sourceItems.map((p) => {
      const nearest = p.batches[0];
      const totalQty = p.batches.reduce((s, b) => s + b.quantity, 0);
      const pullAlert = nearest ? getProductPullAlert(p, nearest) : null;
      const alertDays =
        pullAlert?.alertDays ??
        p.supplier?.alertDaysBefore ??
        p.alertDaysBefore ??
        settings.defaultAlertDays;
      const alertInfo = pullAlert?.alertInfo ?? null;
      const zoneLabels = getProductZoneIds(p)
        .map((id) => blockMap.get(id)?.label || id)
        .join(", ");

      const base: Record<string, unknown> = {
        "Mã vạch": p.barcode,
        "Tên SP": p.name?.trim() || "Chưa đặt tên",
        "Mã nội bộ": p.internalCode ?? "",
        "Vị trí Sơ đồ 2D": zoneLabels,
        "Nhà cung cấp": p.supplier?.name ?? p.supplierName ?? "",
        "Hỗ trợ NCC": p.supplier ? (p.supplier.supportsReturn ? "Có hỗ trợ" : "Không hỗ trợ") : "",
        "HSD gần nhất": nearest ? formatDate(nearest.expDate) : "",
        "Ngày thu khỏi quầy": alertInfo ? alertInfo.pullDateFormatted : "",
        "Thu trước HSD (ngày)": alertInfo ? alertInfo.pullDaysBefore : "",
        "Ngày bắt đầu xử lý": alertInfo ? alertInfo.alertDateFormatted : "",
        "Tổng SL": totalQty,
        "Xử lý trước ngày thu (ngày)": alertDays,
        "Phương án xử lý":
          nearest?.handlingRule?.name ?? p.defaultHandlingRule?.name ?? "",
        "Thời gian sửa": formatDateTime(p.updatedAt),
      };
      for (const f of extraFields) base[f.label] = p.customData?.[f.key] ?? "";
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "TheoDoiHSD");
    XLSX.writeFile(wb, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportSelected = () => {
    const targets = filteredItems.filter((p) => activeSelectedIds.includes(p.id));
    if (targets.length === 0) return;
    exportRowsToExcel(targets, "freshscan-theo-doi-hsd-da-chon");
    showToast(`Đã xuất Excel ${targets.length} sản phẩm đã chọn`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const mapped = raw
        .map((r) => ({
          barcode: String(r["Mã vạch"] ?? r["barcode"] ?? "").trim(),
          name: String(r["Tên SP"] ?? r["name"] ?? "").trim(),
          internalCode: r["Mã nội bộ"] ? String(r["Mã nội bộ"]) : null,
          supplierName: r["Nhà cung cấp"] ? String(r["Nhà cung cấp"]) : null,
          alertDaysBefore: Number(r["Báo date (ngày)"] ?? r["Báo date trước (ngày)"] ?? 7) || 7,
          expDate: r["HSD"] ? String(r["HSD"]) : null,
          quantity: r["Số lượng"] ? Number(r["Số lượng"]) : undefined,
        }))
        .filter((r) => r.barcode);

      if (mapped.length === 0) {
        setMessage("Không tìm thấy cột 'Mã vạch' trong file Excel.");
        return;
      }
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: mapped }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(`Đã import thành công ${data.imported} sản phẩm.`);
        await loadAll();
      } else {
        setMessage(data.error || "Import thất bại");
      }
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const hasActiveFilters =
    Boolean(query.trim()) ||
    urgencyFilter !== "ALL" ||
    Boolean(supplierFilter) ||
    Boolean(zoneFilter) ||
    Boolean(ruleFilter);

  const urgencyPills: { id: UrgencyFilter; label: string; count: number; accent: string }[] = [
    { id: "ALL", label: "Tất cả", count: urgencyCounts.ALL, accent: "bg-[#3A261B] text-[#FDF6EC]" },
    { id: "EXPIRED", label: "Đã hết hạn", count: urgencyCounts.EXPIRED, accent: "bg-red-600 text-white" },
    { id: "DUE_TODAY", label: "Cần thu hôm nay", count: urgencyCounts.DUE_TODAY, accent: "bg-[#F58220] text-white" },
    { id: "LTE_3", label: "≤ 3 ngày", count: urgencyCounts.LTE_3, accent: "bg-amber-600 text-white" },
    { id: "LTE_7", label: "≤ 7 ngày", count: urgencyCounts.LTE_7, accent: "bg-[#4DA32F] text-white" },
  ];

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#FDF6EC] tracking-tight">
            Theo dõi HSD
          </h1>
          <p className="text-xs sm:text-sm text-[#E6D5C3]/85 mt-0.5">
            Chỉ hiển thị các sản phẩm đang có lô bán (ACTIVE) — thao tác 1 chạm kèm hoàn tác 8 giây
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/catalog"
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Package className="w-4 h-4 text-[#F58220]" />
            <span>Danh mục SP</span>
          </Link>

          <Link
            href="/admin?tab=PRODUCT"
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Columns3 className="w-4 h-4 text-[#5CC438]" />
            <span>Quản lý cột ({fields.length})</span>
          </Link>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="fuji-btn-wood text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Upload className="w-4 h-4" />
            <span>Import Excel</span>
          </button>

          <button
            type="button"
            onClick={() => exportRowsToExcel(filteredItems, "freshscan-theo-doi-hsd")}
            className="fuji-btn-green text-xs sm:text-sm px-3.5 py-2.5 min-h-[42px]"
          >
            <Download className="w-4 h-4" />
            <span>Xuất Excel</span>
          </button>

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
            <span>Thêm SP</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="fuji-card-soft px-4 py-3 text-xs font-semibold text-[#2A1A10] flex items-center justify-between">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Advanced Filters Card */}
      <div className="fuji-card p-4 space-y-3">
        {/* Urgency Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6B5344] mr-1">
            <Filter className="w-3.5 h-3.5 text-[#F58220]" />
            <span>Mức độ:</span>
          </span>
          {urgencyPills.map((pill) => {
            const active = urgencyFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setUrgencyFilter(pill.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer",
                  active
                    ? cn(pill.accent, "border-transparent shadow-sm")
                    : "bg-[#FAF3E8] text-[#2A1A10] border-[#E6D5C3] hover:bg-[#F3E7D6]"
                )}
              >
                <span>{pill.label}</span>
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px] font-black",
                    active ? "bg-white/25 text-white" : "bg-[#E6D5C3] text-[#2A1A10]"
                  )}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setUrgencyFilter("ALL");
                setSupplierFilter("");
                setZoneFilter("");
                setRuleFilter("");
              }}
              className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-[#DE6E12] hover:underline"
            >
              <X className="w-3.5 h-3.5" />
              <span>Xoá bộ lọc</span>
            </button>
          )}
        </div>

        {/* Search + Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B5344] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm Barcode, Tên SP, Mã nội bộ..."
              className="fuji-input pl-9 min-h-[42px] text-sm"
            />
          </div>

          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="fuji-input min-h-[42px] text-sm"
          >
            <option value="">Tất cả Nhà cung cấp</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                NCC: {s.name}
              </option>
            ))}
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="fuji-input min-h-[42px] text-sm"
          >
            <option value="">Tất cả Vị trí Sơ đồ 2D</option>
            <option value="__NONE__">Chưa gắn vị trí</option>
            {mapBlocks.map((b) => (
              <option key={b.id} value={b.id}>
                📍 {b.label}
              </option>
            ))}
          </select>

          <select
            value={ruleFilter}
            onChange={(e) => setRuleFilter(e.target.value)}
            className="fuji-input min-h-[42px] text-sm"
          >
            <option value="">Tất cả Phương án xử lý</option>
            <option value="__NONE__">Chưa gán phương án</option>
            {rules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Add / Edit Form */}
      {showForm && (
        <form onSubmit={handleSave} className="fuji-card p-5 space-y-3 border-2 border-[#F58220]">
          <div className="font-bold text-base text-[#2A1A10]">
            {editingId ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              placeholder="Mã vạch *"
              className="fuji-input font-mono"
            />
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Tên sản phẩm (có thể để trống)"
              className="fuji-input sm:col-span-2"
            />
            <input
              value={form.internalCode}
              onChange={(e) => setForm({ ...form, internalCode: e.target.value })}
              placeholder="Mã nội bộ"
              className="fuji-input"
            />
            <select
              value={form.supplierId}
              onChange={(e) => handleSupplierSelect(e.target.value)}
              className="fuji-input"
            >
              <option value="">-- Chọn Nhà cung cấp --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.supportsReturn ? "Có hỗ trợ" : "Không HT"} • {s.alertDaysBefore}d)
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={form.alertDaysBefore}
              onChange={(e) => setForm({ ...form, alertDaysBefore: Number(e.target.value) })}
              placeholder="Báo date trước (ngày)"
              className="fuji-input"
            />
            <select
              value={form.defaultHandlingRuleId}
              onChange={(e) => setForm({ ...form, defaultHandlingRuleId: e.target.value })}
              className="fuji-input"
            >
              <option value="">-- Phương án xử lý --</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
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
              Lưu sản phẩm
            </button>
          </div>
        </form>
      )}

      {/* Data Table */}
      {loading ? (
        <FujiPageLoader message="Đang tải danh sách Theo dõi HSD..." />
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
              <th className="px-4 py-3.5">Vị trí Sơ đồ 2D</th>
              <th className="px-4 py-3.5">HSD gần nhất</th>
              <th className="px-4 py-3.5">Ngày thu khỏi quầy</th>
              <th className="px-4 py-3.5">Ngày xử lý / báo date</th>
              <th className="px-4 py-3.5">Tồn</th>
              <th className="px-4 py-3.5">Nhà cung cấp</th>
              <th className="px-4 py-3.5">Phương án</th>
              {visibleFields.map((f) => (
                <th key={f.id} className="px-4 py-3.5 text-[#DE6E12]">
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-3.5 text-right">Thao tác 1 chạm</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE2D0]">
            {pagination.paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={12 + visibleFields.length} className="px-4 py-12 text-center text-[#6B5344]">
                  Không có sản phẩm đang có lô ACTIVE phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              pagination.paginatedItems.map((p) => {
                  const nearest = p.batches[0];
                  const totalQty = p.batches.reduce((s, b) => s + b.quantity, 0);
                  const pullAlert = nearest ? getProductPullAlert(p, nearest) : null;
                  const daysLeft = nearest ? daysUntilExpiry(nearest.expDate) : 0;
                  const badge =
                    nearest && pullAlert
                      ? getExpiryBadge(
                          daysLeft,
                          pullAlert.alertDays,
                          pullAlert.pullResolved.days
                        )
                      : null;
                  const alertInfo = pullAlert?.alertInfo ?? null;
                  const zoneIds = getProductZoneIds(p);
                  const isSelected = activeSelectedIds.includes(p.id);
                  const rule = nearest?.handlingRule ?? p.defaultHandlingRule;
                  const isBusy = nearest ? busyBatchId === nearest.id : false;

                  return (
                    <tr
                      key={p.id}
                      className={cn(
                        "transition-colors",
                        isSelected ? "bg-[#FFF3E3]" : "hover:bg-[#FAF3E8]/70"
                      )}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(p.id)}
                          aria-label={`Chọn ${p.barcode}`}
                          className="w-4 h-4 accent-[#F58220] cursor-pointer"
                        />
                      </td>

                      {/* Thumbnail WebP */}
                      <td className="px-3 py-3">
                        {p.imageData ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedImage({
                                src: p.imageData!,
                                title: `${p.barcode} — ${p.name?.trim() || "Chưa đặt tên"}`,
                              })
                            }
                            className="relative w-12 h-12 rounded-xl overflow-hidden border border-[#D9C3AC] bg-[#FAF3E8] group block"
                            title="Bấm phóng to ảnh"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.imageData}
                              alt={p.name || p.barcode}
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
                          {p.barcode}
                        </div>
                        <div className="text-xs font-semibold text-[#6B5344] max-w-[210px] truncate">
                          {p.name?.trim() ? p.name : "Chưa đặt tên"}
                        </div>
                        {p.internalCode && (
                          <div className="text-[11px] text-[#6B5344]/80">
                            NB: {p.internalCode}
                          </div>
                        )}
                      </td>

                      {/* 2D Floor Map Badges */}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
                          {zoneIds.length > 0 ? (
                            zoneIds.map((id) => {
                              const blk = blockMap.get(id);
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() =>
                                    setMapPreview({
                                      zoneIds,
                                      product: {
                                        barcode: p.barcode,
                                        name: p.name,
                                        imageData: p.imageData,
                                      },
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
                                  style={{ backgroundColor: blk?.color || "#F58220" }}
                                  title="Xem vị trí trên Sơ đồ 2D"
                                >
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span>{blk?.label || id}</span>
                                </button>
                              );
                            })
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setMapPreview({
                                  zoneIds: [],
                                  product: {
                                    barcode: p.barcode,
                                    name: p.name,
                                    imageData: p.imageData,
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF3E8] border border-[#E6D5C3] text-[#6B5344] hover:border-[#F58220]"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>Chưa gắn</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Nearest Expiry */}
                      <td className="px-4 py-3">
                        {nearest && badge ? (
                          <div className="space-y-1">
                            <span
                              className={cn(
                                "inline-block px-2.5 py-1 rounded-full text-xs font-bold",
                                badge.className
                              )}
                            >
                              {formatDate(nearest.expDate)} • {badge.label}
                            </span>
                            {p.batches.length > 1 && (
                              <div className="text-[11px] font-semibold text-[#6B5344]">
                                +{p.batches.length - 1} lô khác đang bán
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>

                      {/* Pull Date (Ngày thu khỏi quầy) */}
                      <td className="px-4 py-3">
                        {alertInfo ? (
                          <div className="space-y-0.5">
                            <span
                              className={cn(
                                "inline-block px-2.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap",
                                alertInfo.mustPullNow
                                  ? "bg-red-600 text-white shadow-xs"
                                  : alertInfo.daysToPull <= (pullAlert?.alertDays ?? 7)
                                    ? "bg-orange-100 text-orange-800 border border-orange-300"
                                    : "bg-amber-50 text-amber-900 border border-amber-200"
                              )}
                            >
                              {alertInfo.pullDateFormatted}
                            </span>
                            <div className="text-[11px] font-semibold text-[#6B5344]">
                              Trước HSD {alertInfo.pullDaysBefore}d • {alertInfo.pullStatusText}
                            </div>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>

                      {/* Alert Date (Ngày bắt đầu xử lý / báo date từ ngày thu đổ về) */}
                      <td className="px-4 py-3">
                        {alertInfo ? (
                          <span
                            className={cn(
                              "inline-block px-2.5 py-1 rounded-full text-xs font-bold",
                              alertInfo.mustPullNow
                                ? "bg-red-100 text-red-700 border border-red-200"
                                : alertInfo.urgent
                                  ? "bg-orange-100 text-orange-800 border border-orange-200"
                                  : "bg-[#FAF3E8] text-[#2A1A10] border border-[#E6D5C3]"
                            )}
                          >
                            {alertInfo.alertDateFormatted} ({alertInfo.statusText})
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>

                      {/* Quantity */}
                      <td className="px-4 py-3">
                        <div className="font-black text-base text-[#2A1A10]">
                          {nearest?.quantity ?? 0}
                        </div>
                        {p.batches.length > 1 && (
                          <div className="text-[11px] text-[#6B5344]">
                            Tổng: {totalQty}
                          </div>
                        )}
                      </td>

                      {/* Supplier */}
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#2A1A10]">
                          {p.supplier?.name ?? p.supplierName ?? "—"}
                        </div>
                        {p.supplier && (
                          <span
                            className={cn(
                              "inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold",
                              p.supplier.supportsReturn
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                            )}
                          >
                            {p.supplier.supportsReturn ? "Có hỗ trợ" : "Không HT"}
                          </span>
                        )}
                      </td>

                      {/* Handling Rule */}
                      <td className="px-4 py-3">
                        {rule ? (
                          <span
                            className="px-2.5 py-1 rounded-full text-xs font-bold text-white"
                            style={{ backgroundColor: rule.color }}
                          >
                            {rule.name}
                          </span>
                        ) : (
                          <span className="text-xs text-[#6B5344]/60">—</span>
                        )}
                      </td>

                      {/* Dynamic Custom Fields */}
                      {visibleFields.map((f) => (
                        <td key={f.id} className="px-4 py-3">
                          <DynamicFieldDisplay
                            field={f}
                            value={p.customData?.[f.key]}
                            mapBlocks={mapBlocks}
                            compact
                          />
                        </td>
                      ))}

                      {/* 1-tap Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {nearest && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSoldOutBatch(p, nearest)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#4DA32F] hover:bg-[#3E8724] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                                title="Báo bán hết lô gần nhất"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Báo bán hết</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handlePullBatch(p, nearest)}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F58220] hover:bg-[#DE6E12] text-white text-xs font-bold shadow-xs disabled:opacity-50"
                                title="Thu lô gần nhất sang Hàng chờ xử lý"
                              >
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                <span>Thu hàng</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEdit(p)}
                            className="p-2 rounded-xl border border-[#E6D5C3] bg-[#FAF3E8] text-[#2A1A10] hover:bg-[#EFE2D0]"
                            title="Sửa thông tin SP"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            className="p-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                            title="Xoá SP"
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
        <button
          type="button"
          disabled={bulkBusy}
          onClick={handleBulkSoldOut}
          className="fuji-btn-green text-xs sm:text-sm px-3.5 py-2 min-h-[40px]"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Báo bán hết hàng loạt</span>
        </button>
        <button
          type="button"
          disabled={bulkBusy}
          onClick={handleBulkPull}
          className="fuji-btn-primary text-xs sm:text-sm px-3.5 py-2 min-h-[40px]"
        >
          <ArchiveRestore className="w-4 h-4" />
          <span>Thu hàng loạt</span>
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

      {/* 2D Map Preview Modal */}
      {mapPreview && (
        <FloorMapPreviewModal
          highlightZoneIds={mapPreview.zoneIds}
          product={mapPreview.product}
          floorMap={floorMap}
          onClose={() => setMapPreview(null)}
        />
      )}

      {/* Image Zoom Lightbox */}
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
