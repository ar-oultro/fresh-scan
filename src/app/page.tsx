"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Clock,
  Download,
  RefreshCw,
  ScanBarcode,
  TrendingUp,
} from "lucide-react";
import { PushBellButton } from "@/components/notifications/PushBellButton";
import { cn, formatDate, formatDateTime, getExpiryBadge } from "@/lib/utils";

interface DashboardData {
  summary: {
    nearExpiryBatchesCount: number;
    totalNeedActionQty: number;
    pendingOpenCount: number;
    unreadNotifications: number;
  };
  nearestBatches: {
    id: string;
    barcode: string;
    productName: string;
    internalCode: string | null;
    expDate: string;
    daysLeft: number;
    alertDaysBefore: number;
    quantity: number;
    ruleName: string;
    ruleColor: string;
  }[];
  byHandlingRule: {
    name: string;
    color: string;
    itemCount: number;
    totalQty: number;
  }[];
  topExpiringProducts: {
    barcode: string;
    name: string;
    incidents: number;
    totalQty: number;
  }[];
  notifications: {
    id: string;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      if (!res.ok) setError(json.error || "Không thể tải Dashboard");
      else setData(json);
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRunExpiryCheck = async () => {
    setChecking(true);
    try {
      await fetch("/api/push/check-expiry", { method: "POST" });
      await load();
    } finally {
      setChecking(false);
    }
  };

  const handleMarkAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    await load();
  };

  const handleExportReport = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    const s1 = XLSX.utils.json_to_sheet(
      data.nearestBatches.map((b) => ({
        "Mã vạch": b.barcode,
        "Tên SP": b.productName,
        "Mã nội bộ": b.internalCode ?? "",
        HSD: formatDate(b.expDate),
        "Còn lại (ngày)": b.daysLeft,
        "Số lượng": b.quantity,
        "Phương án xử lý": b.ruleName,
      }))
    );
    const s2 = XLSX.utils.json_to_sheet(
      data.byHandlingRule.map((r) => ({
        "Phương án xử lý": r.name,
        "Số lô/mục": r.itemCount,
        "Tổng số lượng": r.totalQty,
      }))
    );
    const s3 = XLSX.utils.json_to_sheet(
      data.topExpiringProducts.map((t) => ({
        "Mã vạch": t.barcode,
        "Tên SP": t.name,
        "Số lần ghi nhận": t.incidents,
        "Tổng SL hết hạn/thu hồi": t.totalQty,
      }))
    );
    XLSX.utils.book_append_sheet(wb, s1, "HSD_Gan_Nhat");
    XLSX.utils.book_append_sheet(wb, s2, "Theo_Phuong_An");
    XLSX.utils.book_append_sheet(wb, s3, "Top_Het_Han");
    XLSX.writeFile(wb, `freshscan-bao-cao-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Quản lý HSD</h1>
          <p className="text-sm text-slate-500">
            Báo cáo cận date, phân bổ phương án xử lý và hộp thông báo đẩy
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PushBellButton />
          <button
            type="button"
            disabled={checking}
            onClick={handleRunExpiryCheck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <RefreshCw className={cn("w-4 h-4", checking && "animate-spin")} />
            <span>Quét cảnh báo</span>
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Xuất báo cáo Excel</span>
          </button>
          <Link
            href="/scan"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Quét mã ngay</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Lô chạm mốc báo date</div>
            <div className="text-xl font-bold text-slate-900">
              {data?.summary.nearExpiryBatchesCount ?? "—"}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Tổng SL cần xử lý</div>
            <div className="text-xl font-bold text-slate-900">
              {data?.summary.totalNeedActionQty ?? "—"}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Hàng chờ xử lý</div>
            <div className="text-xl font-bold text-slate-900">
              {data?.summary.pendingOpenCount ?? "—"}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">Thông báo chưa đọc</div>
            <div className="text-xl font-bold text-slate-900">
              {data?.summary.unreadNotifications ?? "—"}
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left 2 cols: Nearest HSD Table + Top Expiring */}
        <div className="lg:col-span-2 space-y-5">
          {/* 1. Danh sách sắp xếp theo HSD gần nhất */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">
                Danh sách sắp xếp theo HSD gần nhất (FEFO)
              </h2>
              <Link href="/products" className="text-xs font-semibold text-sky-600 hover:underline">
                Xem tất cả
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Mã vạch</th>
                    <th className="px-4 py-2.5">Tên SP</th>
                    <th className="px-4 py-2.5">HSD</th>
                    <th className="px-4 py-2.5">SL</th>
                    <th className="px-4 py-2.5">Phương án</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Đang tải...
                      </td>
                    </tr>
                  ) : !data || data.nearestBatches.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        Chưa có lô hàng đang bán nào.
                      </td>
                    </tr>
                  ) : (
                    data.nearestBatches.map((b) => {
                      const badge = getExpiryBadge(b.daysLeft, b.alertDaysBefore);
                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-sky-700">
                            {b.barcode}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {b.productName}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className={cn("px-2 py-0.5 rounded-full text-xs font-semibold", badge.className)}>
                              {formatDate(b.expDate)} • {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-900">{b.quantity}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className="px-2 py-0.5 rounded-full text-xs font-semibold text-white whitespace-nowrap"
                              style={{ backgroundColor: b.ruleColor }}
                            >
                              {b.ruleName}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Top sản phẩm hay hết hạn + số lượng */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="font-bold text-sm text-slate-900">
              Top sản phẩm hay hết hạn / thu hồi + Số lượng
            </h2>
            {!data || data.topExpiringProducts.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                Chưa có dữ liệu hết hạn / thu hồi.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.topExpiringProducts.map((t, idx) => (
                  <div key={t.barcode} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-red-50 text-red-700 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{t.name}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {t.barcode} • {t.incidents} lần
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-red-100 text-red-800 text-xs font-bold shrink-0">
                      SL: {t.totalQty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right col: By Handling Rule + Push Notification Inbox */}
        <div className="space-y-5">
          {/* 3. Tổng hợp số lượng SP cần xử lý theo các phương án */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">
                Cần xử lý theo Phương án
              </h2>
              <Link href="/handling-rules" className="text-xs text-sky-600 font-semibold hover:underline">
                Cấu hình
              </Link>
            </div>
            {!data || data.byHandlingRule.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                Hiện không có sản phẩm nào cần xử lý.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.byHandlingRule.map((r) => (
                  <div
                    key={r.name}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{r.name}</div>
                        <div className="text-[11px] text-slate-500">{r.itemCount} lô / mục</div>
                      </div>
                    </div>
                    <span className="text-base font-bold text-slate-900 shrink-0">
                      {r.totalQty}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Hộp thông báo đẩy */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-900">Hộp thông báo đẩy</h2>
              {data && data.summary.unreadNotifications > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Đọc hết</span>
                </button>
              )}
            </div>
            {!data || data.notifications.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                Chưa có thông báo nào. Bấm <strong>Quét cảnh báo</strong> để kiểm tra ngay.
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "p-3 rounded-xl border text-xs space-y-1",
                      n.isRead
                        ? "bg-white border-slate-100 text-slate-600"
                        : "bg-sky-50/70 border-sky-200 text-slate-900"
                    )}
                  >
                    <div className="font-bold">{n.title}</div>
                    <div className="text-slate-600 leading-relaxed">{n.body}</div>
                    <div className="text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
