"use client";

import { cn } from "@/lib/utils";

interface FujiLoadingProps {
  message?: string;
  subtext?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Biểu tượng xoay 2 vòng xanh lá - cam mang nhận diện FujiMart trên nền gỗ trầm ấm
 */
export function FujiSpinner({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const dim =
    size === "sm"
      ? "w-5 h-5"
      : size === "lg"
      ? "w-14 h-14"
      : "w-10 h-10";

  return (
    <div className={cn("relative inline-flex items-center justify-center shrink-0", dim)}>
      <span
        className="absolute inset-0 rounded-full border-[3px] border-[#E6D5C3]/40 border-t-[#F58220] border-r-[#F58220] animate-spin"
        style={{ animationDuration: "0.9s" }}
      />
      <span
        className="absolute inset-[4px] rounded-full border-[3px] border-transparent border-b-[#4DA32F] border-l-[#4DA32F] animate-spin"
        style={{ animationDuration: "1.35s", animationDirection: "reverse" }}
      />
      {size === "lg" && (
        <span className="w-3 h-3 rounded-full bg-gradient-to-br from-[#5CC438] to-[#F58220] animate-pulse" />
      )}
    </div>
  );
}

/**
 * Khối loading trung tâm cho trang / bảng dữ liệu
 */
export function FujiPageLoader({
  message = "Đang tải dữ liệu FujiMart...",
  subtext,
  compact = false,
  className,
}: FujiLoadingProps) {
  return (
    <div
      className={cn(
        "fuji-card flex flex-col items-center justify-center text-center",
        compact ? "py-8 px-4 gap-3" : "py-14 px-6 gap-4",
        className
      )}
    >
      <div className="relative flex items-center justify-center">
        <div className="absolute -inset-2 rounded-full bg-gradient-to-tr from-[#4DA32F]/20 via-[#F58220]/20 to-transparent blur-md animate-pulse" />
        <div className="relative w-16 h-16 rounded-2xl bg-[#2C1D14] border border-[#5A3E2E] flex items-center justify-center shadow-lg">
          <FujiSpinner size="lg" />
        </div>
      </div>
      <div className="space-y-1">
        <div className="text-sm sm:text-base font-extrabold text-[#2A1A10] tracking-tight">
          {message}
        </div>
        {subtext ? (
          <div className="text-xs text-[#6B5344]">{subtext}</div>
        ) : (
          <div className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide">
            <span className="text-[#4DA32F]">FUJI</span>
            <span className="text-[#F58220]">MART</span>
            <span className="text-[#8C7260] font-medium">• Fresh Everyday</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Overlay loading toàn màn hình cho các thao tác nặng (Import, Backup, Đồng bộ...)
 */
export function FujiOverlayLoader({
  show,
  message = "Đang xử lý...",
  subtext = "Vui lòng đợi trong giây lát",
}: {
  show: boolean;
  message?: string;
  subtext?: string;
}) {
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[70] bg-[#1A100A]/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="fuji-card max-w-xs w-full p-6 flex flex-col items-center text-center gap-3.5 shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-[#2C1D14] border border-[#5A3E2E] flex items-center justify-center shadow-lg">
          <FujiSpinner size="lg" />
        </div>
        <div className="space-y-1">
          <div className="text-base font-extrabold text-[#2A1A10]">{message}</div>
          <div className="text-xs text-[#6B5344]">{subtext}</div>
        </div>
      </div>
    </div>
  );
}
