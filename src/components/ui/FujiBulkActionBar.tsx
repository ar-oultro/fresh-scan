"use client";

import { CheckSquare, X } from "lucide-react";

interface FujiBulkActionBarProps {
  selectedCount: number;
  totalOnPage?: number;
  onSelectAllPage?: () => void;
  onClear: () => void;
  children: React.ReactNode;
}

/**
 * Thanh thao tác hàng loạt nổi cố định ở đáy màn hình (Floating Bulk Bar)
 * Phong cách gỗ trầm đậm viền cam FujiMart, luôn nằm trong tầm tay khi cuộn bảng dài.
 */
export function FujiBulkActionBar({
  selectedCount,
  totalOnPage,
  onSelectAllPage,
  onClear,
  children,
}: FujiBulkActionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-4xl">
      <div className="rounded-2xl bg-[#2C1D14]/95 backdrop-blur-md border-2 border-[#F58220] text-[#FDF6EC] shadow-[0_14px_38px_rgba(0,0,0,0.55)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F58220] text-white text-xs sm:text-sm font-extrabold shadow-sm">
            <CheckSquare className="w-4 h-4" />
            <span>Đã chọn {selectedCount}</span>
          </span>
          {onSelectAllPage && totalOnPage && selectedCount < totalOnPage && (
            <button
              type="button"
              onClick={onSelectAllPage}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#FDF6EC]"
            >
              Chọn cả trang ({totalOnPage})
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#E6D5C3]"
            title="Bỏ chọn tất cả"
          >
            <X className="w-3.5 h-3.5" />
            <span>Bỏ chọn</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>
    </div>
  );
}
