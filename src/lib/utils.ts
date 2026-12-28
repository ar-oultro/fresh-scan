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

export function getExpiryBadge(daysLeft: number, alertDaysBefore = 7) {
  if (daysLeft < 0) {
    return { label: `Quá hạn ${Math.abs(daysLeft)} ngày`, className: "bg-red-600 text-white" };
  }
  if (daysLeft === 0) {
    return { label: "Hết hạn hôm nay", className: "bg-red-600 text-white" };
  }
  if (daysLeft <= Math.max(2, Math.floor(alertDaysBefore / 2))) {
    return { label: `Còn ${daysLeft} ngày`, className: "bg-red-100 text-red-700 border border-red-200" };
  }
  if (daysLeft <= alertDaysBefore) {
    return { label: `Còn ${daysLeft} ngày`, className: "bg-amber-100 text-amber-800 border border-amber-200" };
  }
  return { label: `Còn ${daysLeft} ngày`, className: "bg-emerald-100 text-emerald-700 border border-emerald-200" };
}
