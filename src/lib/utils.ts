import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function daysUntilExpiry(expDate: Date | string): number {
  const target = typeof expDate === "string" ? new Date(expDate) : new Date(expDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export interface PullRuleItem {
  maxShelfLifeDays: number | null; // null = không giới hạn (trên mức trước đó)
  pullDaysBefore: number;
  label: string;
}

export const DEFAULT_PULL_RULES: PullRuleItem[] = [
  { maxShelfLifeDays: 29, pullDaysBefore: 1, label: "Vòng đời < 30 ngày → Thu trước HSD 1 ngày" },
  { maxShelfLifeDays: 45, pullDaysBefore: 2, label: "Vòng đời 30 – 45 ngày → Thu trước HSD 2 ngày" },
  { maxShelfLifeDays: null, pullDaysBefore: 3, label: "Vòng đời > 45 ngày → Thu trước HSD 3 ngày" },
];

export const PULL_PRESET_OPTIONS = [
  { days: 1, shortLabel: "-1 ngày", hint: "Vòng đời < 30 ngày" },
  { days: 2, shortLabel: "-2 ngày", hint: "Vòng đời 30–45 ngày" },
  { days: 3, shortLabel: "-3 ngày", hint: "Vòng đời > 45 ngày" },
  { days: 5, shortLabel: "-5 ngày", hint: "Hàng dài ngày" },
];

/**
 * Tính số ngày vòng đời sản phẩm = HSD - NSX (nếu có NSX hợp lệ)
 */
export function calcShelfLifeDays(
  mfgDate: Date | string | null | undefined,
  expDate: Date | string | null | undefined
): number | null {
  if (!mfgDate || !expDate) return null;
  const m = typeof mfgDate === "string" ? new Date(mfgDate) : new Date(mfgDate);
  const e = typeof expDate === "string" ? new Date(expDate) : new Date(expDate);
  if (Number.isNaN(m.getTime()) || Number.isNaN(e.getTime())) return null;
  m.setHours(0, 0, 0, 0);
  e.setHours(0, 0, 0, 0);
  const diff = Math.round((e.getTime() - m.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : null;
}

/**
 * Xác định số ngày phải thu hàng trước HSD (pullDaysBefore) theo 3 tầng:
 * 1. Nếu có NSX + HSD -> tự tính vòng đời & khớp bảng quy tắc (VD <29d -> 1 ngày, 30-45d -> 2 ngày)
 * 2. Nếu không có NSX -> lấy pullDaysBefore đã gán trên Danh mục SP
 * 3. Nếu SP chưa gán -> kế thừa từ NCC, hoặc fallback mặc định (1 ngày)
 */
export function resolvePullDaysBefore(params: {
  mfgDate?: Date | string | null;
  expDate?: Date | string | null;
  productPullDays?: number | null;
  supplierPullDays?: number | null;
  pullRules?: PullRuleItem[] | null;
  defaultPullDays?: number;
}): { days: number; source: "shelf_life" | "product" | "supplier" | "default"; shelfLifeDays: number | null } {
  const shelfLifeDays = calcShelfLifeDays(params.mfgDate, params.expDate);
  if (shelfLifeDays !== null) {
    const rules =
      Array.isArray(params.pullRules) && params.pullRules.length > 0
        ? params.pullRules
        : DEFAULT_PULL_RULES;
    const sorted = [...rules].sort((a, b) => {
      if (a.maxShelfLifeDays === null) return 1;
      if (b.maxShelfLifeDays === null) return -1;
      return a.maxShelfLifeDays - b.maxShelfLifeDays;
    });
    for (const r of sorted) {
      if (r.maxShelfLifeDays === null || shelfLifeDays <= r.maxShelfLifeDays) {
        return { days: Math.max(0, r.pullDaysBefore), source: "shelf_life", shelfLifeDays };
      }
    }
  }

  if (typeof params.productPullDays === "number" && Number.isFinite(params.productPullDays) && params.productPullDays >= 0) {
    return { days: params.productPullDays, source: "product", shelfLifeDays };
  }
  if (typeof params.supplierPullDays === "number" && Number.isFinite(params.supplierPullDays) && params.supplierPullDays >= 0) {
    return { days: params.supplierPullDays, source: "supplier", shelfLifeDays };
  }
  return { days: params.defaultPullDays ?? 1, source: "default", shelfLifeDays };
}

/**
 * Tính Ngày thu hàng khỏi quầy = HSD - pullDaysBefore
 */
export function calcPullDateInfo(expDate: Date | string, pullDaysBefore = 1) {
  const exp = typeof expDate === "string" ? new Date(expDate) : new Date(expDate);
  const pullDate = new Date(exp);
  pullDate.setHours(0, 0, 0, 0);
  pullDate.setDate(pullDate.getDate() - Math.max(0, pullDaysBefore));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysToPull = Math.ceil(
    (pullDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  let pullStatusText = `Còn ${daysToPull} ngày tới ngày thu`;
  let mustPullNow = false;
  if (daysToPull < 0) {
    pullStatusText = `Quá ngày thu ${Math.abs(daysToPull)} ngày!`;
    mustPullNow = true;
  } else if (daysToPull === 0) {
    pullStatusText = "PHẢI THU KHỎI QUẦY HÔM NAY!";
    mustPullNow = true;
  }

  return {
    pullDate,
    pullDateFormatted: formatDate(pullDate),
    daysToPull,
    mustPullNow,
    pullStatusText,
    pullDaysBefore: Math.max(0, pullDaysBefore),
  };
}

/**
 * Chuỗi thời gian chuẩn siêu thị:
 * - Ngày thu hàng (Pull Date) = HSD - pullDaysBefore
 * - Ngày bắt đầu báo date / chạy Phương án xử lý (Alert Date) = Ngày thu hàng - alertDaysBefore (tính từ ngày thu đổ về!)
 */
export function calcAlertDateInfo(
  expDate: Date | string,
  alertDaysBefore: number,
  pullDaysBefore = 1
) {
  const pullInfo = calcPullDateInfo(expDate, pullDaysBefore);
  const alertDate = new Date(pullInfo.pullDate);
  alertDate.setDate(alertDate.getDate() - Math.max(0, alertDaysBefore));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysToAlert = Math.ceil(
    (alertDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  let statusText = `Còn ${daysToAlert} ngày tới hạn xử lý`;
  let urgent = false;
  if (pullInfo.mustPullNow) {
    statusText = pullInfo.pullStatusText;
    urgent = true;
  } else if (daysToAlert < 0) {
    statusText = `Đang trong hạn xử lý (${Math.abs(daysToAlert)} ngày)`;
    urgent = true;
  } else if (daysToAlert === 0) {
    statusText = "Bắt đầu xử lý / báo date hôm nay!";
    urgent = true;
  }

  return {
    ...pullInfo,
    alertDate,
    alertDateFormatted: formatDate(alertDate),
    daysToAlert,
    statusText,
    urgent,
  };
}

export function getExpiryBadge(daysLeft: number, alertDaysBefore = 7, pullDaysBefore = 1) {
  const daysToPull = daysLeft - Math.max(0, pullDaysBefore);
  if (daysLeft < 0) {
    return { label: `Hết hạn ${Math.abs(daysLeft)} ngày`, className: "bg-red-700 text-white" };
  }
  if (daysToPull < 0) {
    return { label: `Quá ngày thu ${Math.abs(daysToPull)}d`, className: "bg-red-600 text-white" };
  }
  if (daysToPull === 0) {
    return { label: "Thu hàng hôm nay!", className: "bg-red-600 text-white" };
  }
  if (daysToPull <= Math.max(2, Math.floor(alertDaysBefore / 2))) {
    return { label: `Còn ${daysToPull}d tới ngày thu`, className: "bg-red-100 text-red-700 border border-red-200" };
  }
  if (daysToPull <= alertDaysBefore) {
    return { label: `Còn ${daysToPull}d tới ngày thu`, className: "bg-amber-100 text-amber-800 border border-amber-200" };
  }
  return { label: `Còn ${daysLeft}d HSD`, className: "bg-emerald-100 text-emerald-700 border border-emerald-200" };
}
