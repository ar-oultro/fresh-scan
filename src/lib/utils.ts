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

/**
 * Tự động tính ngày cần báo date = HSD - alertDaysBefore ngày,
 * kèm số ngày còn lại tính đến ngày cần báo đó (không cần nhẩm tay).
 */
export function calcAlertDateInfo(expDate: Date | string, alertDaysBefore: number) {
  const exp = typeof expDate === "string" ? new Date(expDate) : new Date(expDate);
  const alertDate = new Date(exp);
  alertDate.setHours(0, 0, 0, 0);
  alertDate.setDate(alertDate.getDate() - Math.max(0, alertDaysBefore));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysToAlert = Math.ceil(
    (alertDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  let statusText = `Còn ${daysToAlert} ngày tới hạn báo`;
  let urgent = false;
  if (daysToAlert < 0) {
    statusText = `Quá hạn báo ${Math.abs(daysToAlert)} ngày`;
    urgent = true;
  } else if (daysToAlert === 0) {
    statusText = "Đến hạn báo hôm nay!";
    urgent = true;
  }

  return {
    alertDate,
    alertDateFormatted: formatDate(alertDate),
    daysToAlert,
    statusText,
    urgent,
  };
}

export function getExpiryBadge(daysLeft: number, alertDaysBefore = 7) {
  if (daysLeft < 0) {
    return { label: `Quá hạn ${Math.abs(daysLeft)} ngày`, className: "bg-red-600 text-white" };
  }
  if (daysLeft === 0) {
    return { label: "Hết hạn hôm nay", className: "bg-red-600 text-white" };
  }
  if (daysLeft <= Math.max(2, Math.floor(alertDaysBefore / 2))) {
    return { label: `Còn ${daysLeft} ngày`, className: "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200 border border-red-200 dark:border-red-800" };
  }
  if (daysLeft <= alertDaysBefore) {
    return { label: `Còn ${daysLeft} ngày`, className: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 border border-amber-200 dark:border-amber-800" };
  }
  return { label: `Còn ${daysLeft} ngày`, className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800" };
}
