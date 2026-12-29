"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 200] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export function useTablePagination<T>(
  items: T[],
  storageKey: string,
  defaultPageSize: PageSizeOption = 20
) {
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(() => {
    if (typeof window === "undefined") return defaultPageSize;
    try {
      const saved = Number(localStorage.getItem(`fuji_ps_${storageKey}`));
      if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(saved)) {
        return saved as PageSizeOption;
      }
    } catch {
      // ignore
    }
    return defaultPageSize;
  });
  const [page, setPage] = useState(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  const setPageSize = (next: PageSizeOption) => {
    setPageSizeState(next);
    setPage(1);
    try {
      localStorage.setItem(`fuji_ps_${storageKey}`, String(next));
    } catch {
      // ignore
    }
  };

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(totalItems, safePage * pageSize);

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    paginatedItems,
  };
}

interface PaginationBarProps {
  page: number;
  totalPages: number;
  pageSize: PageSizeOption;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  compact?: boolean;
}

export function FujiPaginationBar({
  page,
  totalPages,
  pageSize,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  compact = false,
}: PaginationBarProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#5B4333]",
        compact ? "px-3 py-2" : "px-4 py-3"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-[#2A1A10]">
          Hiển thị{" "}
          <span className="text-[#DE6E12] font-extrabold">
            {startIndex}–{endIndex}
          </span>{" "}
          / {totalItems} mục
        </span>
        <div className="inline-flex items-center gap-1 bg-[#FAF3E8] border border-[#E6D5C3] rounded-xl p-0.5">
          {PAGE_SIZE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onPageSizeChange(opt)}
              className={cn(
                "px-2 py-1 rounded-lg text-xs font-bold transition-colors",
                pageSize === opt
                  ? "bg-[#F58220] text-white shadow-sm"
                  : "text-[#5B4333] hover:bg-[#EFE2D0]"
              )}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
            className="p-1.5 rounded-lg border border-[#E6D5C3] bg-white hover:bg-[#FAF3E8] disabled:opacity-40"
            title="Trang đầu"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="p-1.5 rounded-lg border border-[#E6D5C3] bg-white hover:bg-[#FAF3E8] disabled:opacity-40"
            title="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2.5 py-1 font-bold text-[#2A1A10]">
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="p-1.5 rounded-lg border border-[#E6D5C3] bg-white hover:bg-[#FAF3E8] disabled:opacity-40"
            title="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(totalPages)}
            className="p-1.5 rounded-lg border border-[#E6D5C3] bg-white hover:bg-[#FAF3E8] disabled:opacity-40"
            title="Trang cuối"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

interface FujiTableShellProps {
  children: React.ReactNode;
  pagination?: PaginationBarProps;
  className?: string;
}

/**
 * Khung bọc bảng dữ liệu FujiMart:
 * - Có thanh cuộn ngang bám đỉnh (Sticky Top Scrollbar) đồng bộ 2 chiều với đáy bảng
 * - Có 2 nút lướt ngang nhanh ◀ / ▶ khi bảng rộng hơn màn hình
 * - Tích hợp thanh phân trang 10 / 20 / 50 / 100 / 200 ở đầu và cuối bảng
 */
export function FujiTableShell({
  children,
  pagination,
  className,
}: FujiTableShellProps) {
  const topScrollRef = useRef<HTMLDivElement | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef<"top" | "body" | null>(null);
  const [contentWidth, setContentWidth] = useState(0);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    const bodyEl = bodyScrollRef.current;
    if (!bodyEl) return;

    const measure = () => {
      const sw = bodyEl.scrollWidth;
      const cw = bodyEl.clientWidth;
      setContentWidth(sw);
      setHasOverflow(sw > cw + 2);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(bodyEl);
    if (bodyEl.firstElementChild) {
      ro.observe(bodyEl.firstElementChild);
    }
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [children]);

  const handleTopScroll = () => {
    if (syncingRef.current === "body") return;
    syncingRef.current = "top";
    if (topScrollRef.current && bodyScrollRef.current) {
      bodyScrollRef.current.scrollLeft = topScrollRef.current.scrollLeft;
    }
    requestAnimationFrame(() => {
      syncingRef.current = null;
    });
  };

  const handleBodyScroll = () => {
    if (syncingRef.current === "top") return;
    syncingRef.current = "body";
    if (topScrollRef.current && bodyScrollRef.current) {
      topScrollRef.current.scrollLeft = bodyScrollRef.current.scrollLeft;
    }
    requestAnimationFrame(() => {
      syncingRef.current = null;
    });
  };

  const nudgeScroll = (delta: number) => {
    if (!bodyScrollRef.current) return;
    bodyScrollRef.current.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div className={cn("fuji-card overflow-visible", className)}>
      {/* Thanh phân trang trên đầu */}
      {pagination && (
        <div className="border-b border-[#E6D5C3] bg-[#FFFBF5] rounded-t-[1.25rem]">
          <FujiPaginationBar {...pagination} compact />
        </div>
      )}

      {/* Thanh cuộn ngang bám đỉnh (Sticky Top Scrollbar) + nút lướt nhanh */}
      {hasOverflow && (
        <div className="sticky top-14 md:top-0 z-20 flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FAF3E8]/95 backdrop-blur border-b border-[#E6D5C3] shadow-sm">
          <button
            type="button"
            onClick={() => nudgeScroll(-280)}
            className="shrink-0 p-1 rounded-lg bg-white border border-[#E6D5C3] text-[#2A1A10] hover:bg-[#F58220] hover:text-white hover:border-[#F58220] transition-colors"
            title="Kéo sang trái"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div
            ref={topScrollRef}
            onScroll={handleTopScroll}
            className="flex-1 overflow-x-auto fuji-scrollbar"
          >
            <div style={{ width: `${contentWidth}px`, height: "10px" }} />
          </div>
          <button
            type="button"
            onClick={() => nudgeScroll(280)}
            className="shrink-0 p-1 rounded-lg bg-white border border-[#E6D5C3] text-[#2A1A10] hover:bg-[#F58220] hover:text-white hover:border-[#F58220] transition-colors"
            title="Kéo sang phải"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Nội dung bảng cuộn ngang chính */}
      <div
        ref={bodyScrollRef}
        onScroll={handleBodyScroll}
        className="overflow-x-auto fuji-scrollbar"
      >
        {children}
      </div>

      {/* Thanh phân trang ở cuối */}
      {pagination && pagination.totalItems > 0 && (
        <div className="border-t border-[#E6D5C3] bg-[#FFFBF5] rounded-b-[1.25rem]">
          <FujiPaginationBar {...pagination} />
        </div>
      )}
    </div>
  );
}
