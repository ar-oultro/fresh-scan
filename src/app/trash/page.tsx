"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Trash2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  AlertTriangle,
  HardDrive,
  Clock,
  Settings,
  Package,
  Truck,
  ClipboardList,
  SlidersHorizontal,
  Tag,
  Columns3,
  MapPin,
  Layers,
  CheckSquare,
  Square,
  ShieldAlert,
  ArrowRight,
} from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";
import { useSettings } from "@/components/settings/SettingsContext";
import { FujiBulkActionBar } from "@/components/ui/FujiBulkActionBar";
import { FujiOverlayLoader, FujiPageLoader } from "@/components/ui/FujiLoading";
import {
  FujiPaginationBar,
  useTablePagination,
} from "@/components/ui/FujiTableShell";

type TrashFilterType =
  | "ALL"
  | "PRODUCT"
  | "SUPPLIER"
  | "PENDING_ITEM"
  | "HANDLING_RULE"
  | "PENDING_STATUS"
  | "CUSTOM_FIELD"
  | "MAP_BLOCK";

interface TrashItemDto {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string | null;
  sizeBytes: number;
  deletedAt: string;
  expiresAt: string | null;
}

interface TrashApiResponse {
  items?: TrashItemDto[];
  totalCount?: number;
  usedBytes?: number;
  maxBytes?: number;
  maxSizeMB?: number;
  retentionDays?: number;
  countByType?: Record<string, number>;
  error?: string;
}

interface FilterOption {
  type: TrashFilterType;
  label: string;
}

const FILTER_OPTIONS: FilterOption[] = [
  { type: "ALL", label: "Tất cả" },
  { type: "PRODUCT", label: "Sản phẩm" },
  { type: "SUPPLIER", label: "Nhà cung cấp" },
  { type: "PENDING_ITEM", label: "Hàng chờ" },
  { type: "HANDLING_RULE", label: "Phương án" },
  { type: "PENDING_STATUS", label: "Trạng thái" },
  { type: "CUSTOM_FIELD", label: "Cột dữ liệu" },
  { type: "MAP_BLOCK", label: "Ô Sơ đồ 2D" },
];

const ENTITY_META: Record<
  string,
  {
    label: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  PRODUCT: {
    label: "Sản phẩm",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    icon: Package,
  },
  SUPPLIER: {
    label: "Nhà cung cấp",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-300",
    icon: Truck,
  },
  PENDING_ITEM: {
    label: "Hàng chờ",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    icon: ClipboardList,
  },
  HANDLING_RULE: {
    label: "Phương án",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-300",
    icon: SlidersHorizontal,
  },
  PENDING_STATUS: {
    label: "Trạng thái",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
    icon: Tag,
  },
  CUSTOM_FIELD: {
    label: "Cột dữ liệu",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-300",
    icon: Columns3,
  },
  MAP_BLOCK: {
    label: "Ô Sơ đồ 2D",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    icon: MapPin,
  },
  BATCH: {
    label: "Lô hàng",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
    icon: Layers,
  },
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, "")} MB`;
}

function getExpiryBadgeInfo(expiresAt: string | null, nowMs: number) {
  if (!expiresAt) {
    return {
      text: "Không tự xóa",
      className: "bg-[#EFE4D6] text-[#5A3E2D] border-[#D9C3AC]",
    };
  }
  const expTime = new Date(expiresAt).getTime();
  if (Number.isNaN(expTime)) {
    return {
      text: "Không rõ hạn",
      className: "bg-[#EFE4D6] text-[#5A3E2D] border-[#D9C3AC]",
    };
  }
  const diffDays = Math.max(0, Math.ceil((expTime - nowMs) / (1000 * 60 * 60 * 24)));
  if (diffDays <= 0) {
    return {
      text: "Sắp tự xóa",
      className: "bg-red-100 text-red-700 border-red-300",
    };
  }
  if (diffDays <= 3) {
    return {
      text: `Còn ${diffDays} ngày`,
      className: "bg-red-100 text-red-700 border-red-300",
    };
  }
  if (diffDays <= 7) {
    return {
      text: `Còn ${diffDays} ngày`,
      className: "bg-amber-100 text-amber-800 border-amber-300",
    };
  }
  return {
    text: `Còn ${diffDays} ngày`,
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
}

function notifyTrashUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fuji-trash-updated"));
  }
}

export default function TrashPage() {
  const { showToast } = useSettings();

  const [items, setItems] = useState<TrashItemDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [usedBytes, setUsedBytes] = useState(0);
  const [maxBytes, setMaxBytes] = useState(50 * 1024 * 1024);
  const [maxSizeMB, setMaxSizeMB] = useState(50);
  const [retentionDays, setRetentionDays] = useState(30);
  const [countByType, setCountByType] = useState<Record<string, number>>({});

  const [entityType, setEntityType] = useState<TrashFilterType>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState("Đang xử lý...");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 2-step modal for emptying entire trash
  const [emptyModalStep, setEmptyModalStep] = useState<0 | 1 | 2>(0);

  // Confirm modal for single or bulk permanent deletion
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { mode: "single"; item: TrashItemDto }
    | { mode: "bulk"; ids: string[] }
    | null
  >(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchTrash = useCallback(
    async (options?: { silent?: boolean }) => {
      if (options?.silent) {
        setRefreshing(true);
      }
      try {
        const params = new URLSearchParams();
        if (entityType !== "ALL") {
          params.set("entityType", entityType);
        }
        if (debouncedQuery) {
          params.set("q", debouncedQuery);
        }
        const qs = params.toString();
        const url = qs ? `/api/trash?${qs}` : "/api/trash";
        const res = await fetch(url, { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as TrashApiResponse;

        if (!res.ok) {
          showToast(data.error || "Không thể tải dữ liệu Thùng rác", undefined, {
            isError: true,
          });
          return;
        }

        const nextItems = Array.isArray(data.items) ? data.items : [];
        const nextMaxMB =
          typeof data.maxSizeMB === "number" && data.maxSizeMB > 0
            ? data.maxSizeMB
            : 50;
        const nextMaxBytes =
          typeof data.maxBytes === "number" && data.maxBytes > 0
            ? data.maxBytes
            : nextMaxMB * 1024 * 1024;

        setItems(nextItems);
        setTotalCount(typeof data.totalCount === "number" ? data.totalCount : nextItems.length);
        setUsedBytes(typeof data.usedBytes === "number" ? data.usedBytes : 0);
        setMaxSizeMB(nextMaxMB);
        setMaxBytes(nextMaxBytes);
        setRetentionDays(
          typeof data.retentionDays === "number" ? data.retentionDays : 30
        );
        setCountByType(data.countByType ?? {});
        setNowMs(Date.now());

        const visibleSet = new Set(nextItems.map((i) => i.id));
        setSelectedIds((prev) => prev.filter((id) => visibleSet.has(id)));
      } catch {
        showToast("Lỗi kết nối khi tải Thùng rác", undefined, { isError: true });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [entityType, debouncedQuery, showToast]
  );

  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      if (active) {
        void fetchTrash();
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [fetchTrash]);

  const pagination = useTablePagination(items, "trash", 20);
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

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageIds = useMemo(
    () => pagination.paginatedItems.map((item) => item.id),
    [pagination.paginatedItems]
  );
  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedSet.has(id));

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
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

  // Capacity progress calculations
  const usagePercent = useMemo(() => {
    if (maxBytes <= 0) return 0;
    return Math.min(100, (usedBytes / maxBytes) * 100);
  }, [usedBytes, maxBytes]);

  const usagePercentLabel = useMemo(() => {
    if (usedBytes > 0 && usagePercent < 0.1) return "<0.1%";
    return `${Number(usagePercent.toFixed(1))}%`;
  }, [usedBytes, usagePercent]);

  const progressColor = useMemo(() => {
    if (usagePercent >= 90) return "#DC2626";
    if (usagePercent >= 70) return "#F58220";
    return "#4DA32F";
  }, [usagePercent]);

  const handleRestoreOne = async (item: TrashItemDto) => {
    setBusy(true);
    setBusyMessage(`Đang khôi phục "${item.title}"...`);
    try {
      const res = await fetch(`/api/trash/${item.id}/restore`, {
        method: "POST",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok || data.ok === false) {
        showToast(
          data.message || data.error || "Không thể khôi phục mục này",
          undefined,
          { isError: true }
        );
        return;
      }

      showToast(data.message || `Đã khôi phục "${item.title}" thành công!`);
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      await fetchTrash({ silent: true });
      notifyTrashUpdated();
    } catch {
      showToast("Lỗi kết nối khi khôi phục dữ liệu", undefined, { isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkRestore = async () => {
    if (selectedIds.length === 0) return;
    const targets = [...selectedIds];
    setBusy(true);

    let successCount = 0;
    const errors: string[] = [];
    const restoredIds = new Set<string>();

    try {
      for (let i = 0; i < targets.length; i++) {
        const id = targets[i];
        setBusyMessage(`Đang khôi phục ${i + 1}/${targets.length} mục...`);
        try {
          const res = await fetch(`/api/trash/${id}/restore`, {
            method: "POST",
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            message?: string;
            error?: string;
          };
          if (res.ok && data.ok !== false) {
            successCount += 1;
            restoredIds.add(id);
          } else {
            errors.push(data.message || data.error || `Mục ${id} lỗi khôi phục`);
          }
        } catch {
          errors.push(`Lỗi kết nối khi khôi phục mục ${id}`);
        }
      }

      if (successCount > 0 && errors.length === 0) {
        showToast(`Đã khôi phục thành công ${successCount} mục về đúng vị trí cũ!`);
      } else if (successCount > 0 && errors.length > 0) {
        showToast(
          `Đã khôi phục ${successCount}/${targets.length} mục. ${errors.length} mục bị lỗi: ${errors[0]}`,
          undefined,
          { isError: true }
        );
      } else {
        showToast(errors[0] || "Không thể khôi phục các mục đã chọn", undefined, {
          isError: true,
        });
      }

      setSelectedIds((prev) => prev.filter((id) => !restoredIds.has(id)));
      await fetchTrash({ silent: true });
      notifyTrashUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteConfirm) return;
    const current = deleteConfirm;
    setDeleteConfirm(null);
    setBusy(true);

    try {
      if (current.mode === "single") {
        setBusyMessage(`Đang xóa vĩnh viễn "${current.item.title}"...`);
        const res = await fetch(`/api/trash/${current.item.id}`, {
          method: "DELETE",
        });
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          showToast(data.error || "Không thể xóa vĩnh viễn mục này", undefined, {
            isError: true,
          });
          return;
        }
        showToast(data.message || `Đã xóa vĩnh viễn "${current.item.title}".`);
        setSelectedIds((prev) => prev.filter((id) => id !== current.item.id));
      } else {
        setBusyMessage(`Đang xóa vĩnh viễn ${current.ids.length} mục...`);
        const res = await fetch("/api/trash", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: current.ids }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
          deletedCount?: number;
        };
        if (!res.ok) {
          showToast(data.error || "Không thể xóa vĩnh viễn các mục đã chọn", undefined, {
            isError: true,
          });
          return;
        }
        showToast(
          data.message ||
            `Đã xóa vĩnh viễn ${data.deletedCount ?? current.ids.length} mục.`
        );
        setSelectedIds([]);
      }

      await fetchTrash({ silent: true });
      notifyTrashUpdated();
    } catch {
      showToast("Lỗi kết nối khi xóa vĩnh viễn", undefined, { isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleEmptyTrash = async () => {
    setEmptyModalStep(0);
    setBusy(true);
    setBusyMessage("Đang dọn sạch toàn bộ Thùng rác...");
    try {
      const res = await fetch("/api/trash", {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        deletedCount?: number;
      };
      if (!res.ok) {
        showToast(data.error || "Không thể dọn sạch Thùng rác", undefined, {
          isError: true,
        });
        return;
      }
      showToast(data.message || "Đã dọn sạch toàn bộ Thùng rác FujiMart!");
      setSelectedIds([]);
      await fetchTrash({ silent: true });
      notifyTrashUpdated();
    } catch {
      showToast("Lỗi kết nối khi dọn sạch Thùng rác", undefined, { isError: true });
    } finally {
      setBusy(false);
    }
  };

  const getFilterCount = (type: TrashFilterType): number => {
    if (type === "ALL") return totalCount;
    return countByType[type] ?? 0;
  };

  if (loading) {
    return <FujiPageLoader message="Đang tải Thùng rác FujiMart..." />;
  }

  return (
    <div className="space-y-6 pb-24 md:pb-12">
      <FujiOverlayLoader show={busy} message={busyMessage} />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3A261B] border border-[#5A3E2D] text-xs font-bold text-[#F58220]">
            <Trash2 className="w-3.5 h-3.5" />
            <span>Lưu trữ tạm an toàn • FujiMart FreshScan</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-[#FDF6EC]">
            Thùng rác dữ liệu
          </h1>
          <p className="text-sm text-[#E6D5C3] max-w-2xl">
            Khôi phục dữ liệu đã xóa về <strong>đúng vị trí &amp; liên kết cũ</strong> (sản phẩm kèm lô hàng, nhà cung cấp nối lại SP, cột động hiện lại giá trị cũ, ô Sơ đồ 2D về đúng tọa độ).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={refreshing || busy}
            onClick={() => void fetchTrash({ silent: true })}
            className="fuji-btn-wood"
          >
            <RefreshCw className={cn("w-5 h-5", refreshing && "animate-spin")} />
            <span>{refreshing ? "Đang tải..." : "Làm mới"}</span>
          </button>

          <button
            type="button"
            disabled={totalCount === 0 || busy}
            onClick={() => setEmptyModalStep(1)}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-5 h-5" />
            <span>Dọn sạch thùng rác</span>
          </button>
        </div>
      </div>

      {/* Thẻ Mức dung lượng chứa & Giới hạn */}
      <section className="fuji-card p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#2C1D14] text-[#F58220] flex items-center justify-center shrink-0 shadow">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-extrabold text-[#2A1A10]">
                Mức dung lượng chứa &amp; Giới hạn
              </h2>
              <p className="text-sm font-bold text-[#4B3426]">
                Đang chứa:{" "}
                <span className="text-[#2A1A10] font-black">
                  {formatBytes(usedBytes)}
                </span>{" "}
                / Giới hạn:{" "}
                <span className="text-[#2A1A10] font-black">{maxSizeMB} MB</span>{" "}
                <span
                  className="inline-block ml-1 px-2 py-0.5 rounded-full text-xs font-black text-white"
                  style={{ backgroundColor: progressColor }}
                >
                  {usagePercentLabel}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF3E8] border border-[#E6D5C3] text-xs font-bold text-[#4B3426]">
              <Clock className="w-4 h-4 text-[#F58220]" />
              <span>
                {retentionDays === 0
                  ? "Không tự động xóa"
                  : retentionDays === 30
                    ? "Tự động dọn: Mặc định 30 ngày"
                    : `Tự động dọn: ${retentionDays} ngày`}
              </span>
            </div>

            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3A261B] hover:bg-[#4A3123] text-[#FDF6EC] text-xs font-bold transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-[#F58220]" />
              <span>Điều chỉnh cài đặt</span>
            </Link>
          </div>
        </div>

        {/* Large progress bar */}
        <div className="space-y-1.5">
          <div className="w-full h-4 rounded-full bg-[#EFE4D6] border border-[#E6D5C3] overflow-hidden p-0.5">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${usedBytes > 0 ? Math.max(2, usagePercent) : 0}%`,
                backgroundColor: progressColor,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-[#6B5344] font-medium">
            <span>Tổng {totalCount} mục đang lưu trong Thùng rác</span>
            <span>
              {usagePercent >= 90
                ? "Cảnh báo: Sắp đầy dung lượng thùng rác!"
                : usagePercent >= 70
                  ? "Dung lượng đã vượt 70%, nên dọn bớt mục không cần."
                  : "Dung lượng ổn định"}
            </span>
          </div>
        </div>
      </section>

      {/* Thanh lọc theo loại dữ liệu & Ô tìm kiếm */}
      <section className="fuji-card p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-5 h-5 text-[#8C7260] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên, mã vạch, NCC, mô tả..."
              className="fuji-input pl-11 pr-10"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#6B5344] hover:bg-[#FAF3E8]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {items.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#D9C3AC] bg-[#FAF3E8] hover:bg-[#F2E5D3] text-sm font-bold text-[#2A1A10] cursor-pointer self-start lg:self-auto"
            >
              {allOnPageSelected ? (
                <CheckSquare className="w-5 h-5 text-[#4DA32F]" />
              ) : (
                <Square className="w-5 h-5 text-[#8C7260]" />
              )}
              <span>
                {allOnPageSelected
                  ? `Bỏ chọn trang này (${pagination.paginatedItems.length})`
                  : `Chọn cả trang (${pagination.paginatedItems.length})`}
              </span>
            </button>
          )}
        </div>

        {/* Pills */}
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = entityType === opt.type;
            const count = getFilterCount(opt.type);
            return (
              <button
                key={opt.type}
                type="button"
                onClick={() => setEntityType(opt.type)}
                className={cn(
                  "inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold border transition-all cursor-pointer",
                  active
                    ? "bg-[#F58220] border-[#DE6E12] text-white shadow-sm"
                    : "bg-[#FAF3E8] border-[#E6D5C3] text-[#4B3426] hover:border-[#C9AE94] hover:bg-[#F4E9DA]"
                )}
              >
                <span>{opt.label}</span>
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[11px] font-black",
                    active
                      ? "bg-white/25 text-white"
                      : "bg-[#E6D5C3]/80 text-[#2A1A10]"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Danh sách mục trong Thùng rác */}
      {items.length === 0 ? (
        <div className="fuji-card p-10 md:p-14 text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FAF3E8] border border-[#E6D5C3] flex items-center justify-center text-[#8C7260]">
            <Trash2 className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-extrabold text-[#2A1A10]">
            {debouncedQuery || entityType !== "ALL"
              ? "Không tìm thấy mục nào khớp bộ lọc"
              : "Thùng rác hiện đang trống"}
          </h3>
          <p className="text-sm text-[#6B5344] max-w-md mx-auto">
            {debouncedQuery || entityType !== "ALL"
              ? "Hãy thử xóa từ khóa tìm kiếm hoặc chuyển sang tab Tất cả."
              : "Khi bạn xóa Sản phẩm, Nhà cung cấp, Hàng chờ, Phương án, Cột động hoặc Ô Sơ đồ 2D, dữ liệu sẽ được giữ tạm ở đây để có thể khôi phục bất cứ lúc nào."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} compact />
          </div>

          {pagination.paginatedItems.map((item) => {
            const checked = selectedSet.has(item.id);
            const meta = ENTITY_META[item.entityType] ?? {
              label: item.entityType,
              badgeClass: "bg-stone-100 text-stone-800 border-stone-300",
              icon: Layers,
            };
            const TypeIcon = meta.icon;
            const expiryBadge = getExpiryBadgeInfo(item.expiresAt, nowMs);

            return (
              <article
                key={item.id}
                className={cn(
                  "fuji-card p-4 md:p-5 transition-all",
                  checked && "ring-2 ring-[#F58220] bg-[#FFF8EE]"
                )}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Checkbox + Info */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(item.id)}
                      aria-label={`Chọn ${item.title}`}
                      className="mt-0.5 p-1 rounded-lg text-[#4B3426] hover:bg-[#FAF3E8] shrink-0 cursor-pointer"
                    >
                      {checked ? (
                        <CheckSquare className="w-6 h-6 text-[#F58220]" />
                      ) : (
                        <Square className="w-6 h-6 text-[#8C7260]" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Badges row */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border",
                            meta.badgeClass
                          )}
                        >
                          <TypeIcon className="w-3.5 h-3.5" />
                          <span>{meta.label}</span>
                        </span>

                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-[#FAF3E8] text-[#4B3426] border border-[#E6D5C3]">
                          {formatBytes(item.sizeBytes)}
                        </span>

                        <span
                          className={cn(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold border",
                            expiryBadge.className
                          )}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{expiryBadge.text}</span>
                        </span>
                      </div>

                      {/* Title & subtitle */}
                      <div>
                        <h3 className="text-base md:text-lg font-black text-[#2A1A10] break-words">
                          {item.title}
                        </h3>
                        {item.subtitle && (
                          <p className="text-sm text-[#6B5344] mt-0.5 break-words">
                            {item.subtitle}
                          </p>
                        )}
                      </div>

                      {/* Deleted timestamp */}
                      <div className="text-xs font-medium text-[#8C7260]">
                        Đã xóa lúc:{" "}
                        <span className="text-[#4B3426] font-semibold">
                          {formatDateTime(item.deletedAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: 2 clear action buttons */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 pl-9 lg:pl-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestoreOne(item)}
                      className="fuji-btn-green"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Khôi phục</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setDeleteConfirm({ mode: "single", item })
                      }
                      className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-2.5 rounded-2xl font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Xóa vĩnh viễn</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          <div className="fuji-card overflow-hidden">
            <FujiPaginationBar {...paginationProps} />
          </div>
        </div>
      )}

      <FujiBulkActionBar
        selectedCount={selectedIds.length}
        totalOnPage={pagination.paginatedItems.length}
        onSelectAllPage={selectAllOnPage}
        onClear={() => setSelectedIds([])}
      >
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleBulkRestore()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4DA32F] hover:bg-[#3E8724] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Khôi phục đã chọn</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            setDeleteConfirm({ mode: "bulk", ids: [...selectedIds] })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="w-4 h-4" />
          <span>Xóa vĩnh viễn đã chọn</span>
        </button>
      </FujiBulkActionBar>

      {/* Modal xác nhận xóa vĩnh viễn (1 mục hoặc nhiều mục) */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fuji-card max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-[#2A1A10]">
                  Xác nhận xóa vĩnh viễn
                </h3>
                <p className="text-sm text-[#4B3426] leading-relaxed">
                  {deleteConfirm.mode === "single" ? (
                    <>
                      Bạn có chắc muốn xóa vĩnh viễn{" "}
                      <strong>&ldquo;{deleteConfirm.item.title}&rdquo;</strong>?
                      Dữ liệu sẽ không thể khôi phục lại nữa.
                    </>
                  ) : (
                    <>
                      Bạn có chắc muốn xóa vĩnh viễn{" "}
                      <strong>{deleteConfirm.ids.length} mục đã chọn</strong>?
                      Dữ liệu sẽ bị xóa hoàn toàn và không thể khôi phục.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="fuji-btn-wood"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPermanentDelete()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-2xl font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa vĩnh viễn</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận 2 bước: Dọn sạch toàn bộ thùng rác */}
      {emptyModalStep > 0 && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fuji-card max-w-md w-full p-6 space-y-5 shadow-2xl border-2 border-red-400">
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-black">
                Bước {emptyModalStep} / 2
              </span>
              <button
                type="button"
                onClick={() => setEmptyModalStep(0)}
                aria-label="Đóng hộp thoại"
                className="p-1.5 rounded-lg text-[#6B5344] hover:bg-[#FAF3E8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {emptyModalStep === 1 ? (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-black text-[#2A1A10]">
                      Dọn sạch toàn bộ Thùng rác?
                    </h3>
                    <p className="text-sm text-[#4B3426] leading-relaxed">
                      Thao tác này sẽ xóa vĩnh viễn toàn bộ{" "}
                      <strong>{totalCount} mục</strong> (đang chiếm{" "}
                      <strong>{formatBytes(usedBytes)}</strong>) khỏi hệ thống.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                  Mọi liên kết sản phẩm, lô hàng, nhà cung cấp hoặc cột dữ liệu trong thùng rác sẽ mất hoàn toàn và không thể khôi phục.
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEmptyModalStep(0)}
                    className="fuji-btn-wood"
                  >
                    Giữ lại
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmptyModalStep(2)}
                    className="fuji-btn-primary"
                  >
                    <span>Tiếp tục xác nhận</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow">
                    <Trash2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-black text-red-700">
                      Xác nhận lần cuối: Xóa sạch vĩnh viễn!
                    </h3>
                    <p className="text-sm text-[#4B3426] leading-relaxed">
                      Bạn chắc chắn muốn dọn sạch tất cả{" "}
                      <strong>{totalCount} mục</strong> trong Thùng rác FujiMart?
                      Hành động này không thể hoàn tác.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEmptyModalStep(1)}
                    className="fuji-btn-wood"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEmptyTrash()}
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-2xl font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Tôi hiểu, dọn sạch ngay</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
