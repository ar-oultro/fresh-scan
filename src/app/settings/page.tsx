"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  Store,
  Sliders,
  ScanBarcode,
  DatabaseBackup,
  ShieldAlert,
  Save,
  Download,
  Upload,
  FileSpreadsheet,
  Volume2,
  Smartphone,
  Snowflake,
  Layers,
  Check,
  Loader2,
  RotateCcw,
  CalendarClock,
  Trash2,
  ExternalLink,
  ImagePlus,
  Sparkles,
} from "lucide-react";
import {
  AppSettingsDto,
  ButtonSize,
  DEFAULT_APP_SETTINGS,
  useSettings,
} from "@/components/settings/SettingsContext";
import { FujiOverlayLoader, FujiPageLoader } from "@/components/ui/FujiLoading";
import { compressToWebp } from "@/lib/image-webp";
import { DEFAULT_PULL_RULES, type PullRuleItem } from "@/lib/utils";

const BARCODE_FORMAT_OPTIONS: Array<{
  id: string;
  label: string;
  hint: string;
}> = [
  { id: "ean_13", label: "EAN-13", hint: "Chuẩn mã vạch siêu thị phổ biến nhất" },
  { id: "ean_8", label: "EAN-8", hint: "Sản phẩm kích thước nhỏ" },
  { id: "upc_a", label: "UPC-A", hint: "Hàng nhập khẩu Bắc Mỹ" },
  { id: "upc_e", label: "UPC-E", hint: "UPC rút gọn" },
  { id: "code_128", label: "Code-128", hint: "Tem nội bộ / mã cân điện tử" },
  { id: "itf", label: "ITF (2 of 5)", hint: "Mã trên thùng carton" },
  { id: "qr_code", label: "QR Code", hint: "Mã vuông 2D trên bao bì mới" },
];

const BUTTON_SIZE_OPTIONS: Array<{
  value: ButtonSize;
  label: string;
  desc: string;
}> = [
  { value: "normal", label: "Bình thường", desc: "Gọn cho màn hình nhỏ" },
  { value: "large", label: "Lớn (Khuyên dùng)", desc: "Dễ bấm bằng một tay" },
  { value: "xl", label: "Siêu lớn", desc: "Chữ to, nút rất dễ chạm" },
];

interface BackupApiResponse {
  exportedAt?: string;
  data?: Record<string, Array<Record<string, unknown>>>;
}

interface RestoreReport {
  totalRestored: number;
  restored: Record<string, number>;
}

export default function SettingsPage() {
  const {
    settings,
    loading,
    saving,
    updateSettings,
    previewAppearance,
    showToast,
  } = useSettings();

  const [draft, setDraft] = useState<Partial<AppSettingsDto>>({});
  const form = useMemo<AppSettingsDto>(
    () => ({
      ...settings,
      ...draft,
      extra: {
        ...(settings.extra ?? {}),
        ...(draft.extra ?? {}),
      },
    }),
    [settings, draft]
  );

  const pullRules = useMemo<PullRuleItem[]>(() => {
    const raw = form.extra?.pullRules;
    if (Array.isArray(raw) && raw.length > 0) {
      return DEFAULT_PULL_RULES.map((def, idx) => {
        const candidate = raw[idx] as Partial<PullRuleItem> | undefined;
        return {
          maxShelfLifeDays:
            candidate && "maxShelfLifeDays" in candidate
              ? (candidate.maxShelfLifeDays ?? null)
              : def.maxShelfLifeDays,
          pullDaysBefore:
            typeof candidate?.pullDaysBefore === "number" &&
            Number.isFinite(candidate.pullDaysBefore)
              ? Math.max(0, Math.round(candidate.pullDaysBefore))
              : def.pullDaysBefore,
          label: def.label,
        };
      });
    }
    return DEFAULT_PULL_RULES;
  }, [form.extra]);

  const defaultPullDays = useMemo(() => {
    const val = form.extra?.defaultPullDays;
    return typeof val === "number" && Number.isFinite(val)
      ? Math.max(0, Math.round(val))
      : 1;
  }, [form.extra]);

  const trashRetentionDays = useMemo(() => {
    const val = form.extra?.trashRetentionDays;
    return typeof val === "number" && Number.isFinite(val)
      ? Math.max(0, Math.round(val))
      : 30;
  }, [form.extra]);

  const trashMaxSizeMB = useMemo(() => {
    const val = form.extra?.trashMaxSizeMB;
    return typeof val === "number" && Number.isFinite(val) && val > 0
      ? Math.round(val)
      : 50;
  }, [form.extra]);

  const updateTrashRetentionDays = (days: number) => {
    const safeDays = Math.max(0, Math.min(3650, Math.round(days) || 0));
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        trashRetentionDays: safeDays,
      },
    }));
  };

  const updateTrashMaxSizeMB = (mb: number) => {
    const safeMB = Math.max(1, Math.min(10240, Math.round(mb) || 1));
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        trashMaxSizeMB: safeMB,
      },
    }));
  };

  const updatePullRuleDays = (index: number, days: number) => {
    const safeDays = Math.max(0, Math.min(90, Math.round(days) || 0));
    const nextRules = pullRules.map((r, idx) => {
      if (idx !== index) return r;
      const prefix =
        r.maxShelfLifeDays === 29
          ? "Vòng đời < 30 ngày"
          : r.maxShelfLifeDays === 45
            ? "Vòng đời 30 – 45 ngày"
            : "Vòng đời > 45 ngày";
      return {
        ...r,
        pullDaysBefore: safeDays,
        label: `${prefix} → Thu trước HSD ${safeDays} ngày`,
      };
    });
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        pullRules: nextRules,
      },
    }));
  };

  const updateDefaultPullDays = (days: number) => {
    const safeDays = Math.max(0, Math.min(90, Math.round(days) || 0));
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        defaultPullDays: safeDays,
      },
    }));
  };

  const handleResetPullRules = () => {
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        pullRules: DEFAULT_PULL_RULES,
        defaultPullDays: 1,
      },
    }));
    showToast("Đã đặt lại quy tắc thu hàng mặc định (1 / 2 / 3 ngày) — bấm Lưu để áp dụng");
  };
  const [backingUp, setBackingUp] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [restoreReport, setRestoreReport] = useState<RestoreReport | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const customBgImage = useMemo(() => {
    const val = form.extra?.customBgImage;
    return typeof val === "string" && val.trim() ? val.trim() : "";
  }, [form.extra]);

  const bgFit = useMemo<"cover" | "contain" | "fill" | "repeat">(() => {
    const val = form.extra?.bgFit;
    return val === "contain" || val === "fill" || val === "repeat" ? val : "cover";
  }, [form.extra]);

  const bgPosition = useMemo<"center" | "top" | "bottom">(() => {
    const val = form.extra?.bgPosition;
    return val === "top" || val === "bottom" ? val : "center";
  }, [form.extra]);

  const previewBgUrl = customBgImage || "/images/fujimart-bg.jpg";
  const previewBgSize =
    bgFit === "fill" ? "100% 100%" : bgFit === "repeat" ? "auto" : bgFit;
  const previewBgRepeat = bgFit === "repeat" ? "repeat" : "no-repeat";

  const handleBgImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingBg(true);
    try {
      const webpDataUrl = await compressToWebp(file, 1440, 0.8);
      setDraft((prev) => ({
        ...prev,
        extra: {
          ...(prev.extra ?? {}),
          customBgImage: webpDataUrl,
        },
      }));
      showToast("Đã nén ảnh nền WebP — xem trước trực tiếp bên dưới, bấm Lưu để áp dụng toàn trang!");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Không thể xử lý tệp hình ảnh",
        undefined,
        { isError: true }
      );
    } finally {
      setUploadingBg(false);
    }
  };

  const handleResetDefaultBg = () => {
    setDraft((prev) => ({
      ...prev,
      extra: {
        ...(prev.extra ?? {}),
        customBgImage: "",
      },
    }));
    showToast("Đã chuyển về ảnh nền FujiMart mặc định — bấm Lưu để áp dụng");
  };

  const handleOpacityChange = (percent: number) => {
    const bgOpacity = Math.min(0.8, Math.max(0, percent / 100));
    setDraft((prev) => ({ ...prev, bgOpacity }));
    previewAppearance(bgOpacity, form.bgBlur);
  };

  const handleBlurChange = (bgBlur: number) => {
    const clamped = Math.min(16, Math.max(0, Math.round(bgBlur)));
    setDraft((prev) => ({ ...prev, bgBlur: clamped }));
    previewAppearance(form.bgOpacity, clamped);
  };

  const toggleBarcodeFormat = (formatId: string) => {
    setDraft((prev) => {
      const currentFormats = prev.barcodeFormats ?? settings.barcodeFormats;
      const exists = currentFormats.includes(formatId);
      const next = exists
        ? currentFormats.filter((f) => f !== formatId)
        : [...currentFormats, formatId];
      return {
        ...prev,
        barcodeFormats: next.length > 0 ? next : [formatId],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await updateSettings({
      storeName: form.storeName.trim() || DEFAULT_APP_SETTINGS.storeName,
      branchName: form.branchName.trim() || DEFAULT_APP_SETTINGS.branchName,
      bgOpacity: form.bgOpacity,
      bgBlur: form.bgBlur,
      buttonSize: form.buttonSize,
      coldRoomMode: form.coldRoomMode,
      defaultAlertDays: form.defaultAlertDays,
      soundEnabled: form.soundEnabled,
      vibrateEnabled: form.vibrateEnabled,
      autoMergeSameExp: form.autoMergeSameExp,
      barcodeFormats: form.barcodeFormats,
      disableAuth: form.disableAuth,
      extra: {
        ...(form.extra ?? {}),
        pullRules,
        defaultPullDays,
        trashRetentionDays,
        trashMaxSizeMB,
      },
    });
    if (saved) {
      setDraft({});
      showToast("Đã lưu cài đặt FujiMart FreshScan!");
    }
  };

  const handleResetAppearance = () => {
    setDraft((prev) => ({
      ...prev,
      bgOpacity: 0.25,
      bgBlur: DEFAULT_APP_SETTINGS.bgBlur,
      buttonSize: DEFAULT_APP_SETTINGS.buttonSize,
      coldRoomMode: DEFAULT_APP_SETTINGS.coldRoomMode,
      extra: {
        ...(prev.extra ?? {}),
        customBgImage: "",
        bgFit: "cover",
        bgPosition: "center",
      },
    }));
    previewAppearance(0.25, DEFAULT_APP_SETTINGS.bgBlur);
    showToast("Đã đặt lại thông số giao diện mặc định — bấm Lưu để áp dụng lâu dài");
  };

  const handleDownloadJsonBackup = async () => {
    setBackingUp(true);
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      if (!res.ok) throw new Error("Lỗi tải backup");
      const payload = (await res.json()) as BackupApiResponse;
      const dateStr = (payload.exportedAt || new Date().toISOString()).slice(0, 10);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `fujimart-freshscan-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Đã tải file sao lưu JSON thành công!");
    } catch {
      showToast("Không thể tải file sao lưu JSON", undefined, { isError: true });
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setRestoring(true);
    setRestoreReport(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as unknown;

      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        totalRestored?: number;
        restored?: Record<string, number>;
      };

      if (!res.ok || !data.ok) {
        showToast(data.error || "Khôi phục dữ liệu thất bại", undefined, {
          isError: true,
        });
        return;
      }

      setRestoreReport({
        totalRestored: data.totalRestored ?? 0,
        restored: data.restored ?? {},
      });
      showToast(`Đã khôi phục ${data.totalRestored ?? 0} bản ghi an toàn!`);
    } catch {
      showToast("File JSON không hợp lệ hoặc bị lỗi đọc", undefined, {
        isError: true,
      });
    } finally {
      setRestoring(false);
    }
  };

  const handleExportAllExcel = async () => {
    setExportingExcel(true);
    try {
      const res = await fetch("/api/backup", { cache: "no-store" });
      if (!res.ok) throw new Error("Lỗi tải dữ liệu");
      const payload = (await res.json()) as BackupApiResponse;
      const data = payload.data || {};

      const wb = XLSX.utils.book_new();
      const sheets: Array<{ key: string; sheetName: string }> = [
        { key: "products", sheetName: "SanPham" },
        { key: "batches", sheetName: "LoHang_HSD" },
        { key: "pendingItems", sheetName: "HangChoXuLy" },
        { key: "suppliers", sheetName: "NhaCungCap" },
        { key: "handlingRules", sheetName: "PhuongAnCanDate" },
        { key: "pendingStatuses", sheetName: "TrangThaiXuLy" },
        { key: "customFields", sheetName: "CotDong" },
        { key: "floorMaps", sheetName: "SoDo2D" },
        { key: "appSettings", sheetName: "CaiDat" },
      ];

      for (const { key, sheetName } of sheets) {
        const rows = (data[key] || []).map((row) => {
          const flat: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(row)) {
            if (v !== null && typeof v === "object") {
              flat[k] = JSON.stringify(v);
            } else {
              flat[k] = v;
            }
          }
          return flat;
        });
        const ws = XLSX.utils.json_to_sheet(
          rows.length > 0 ? rows : [{ GhiChu: "Chưa có dữ liệu" }]
        );
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      }

      const dateStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `fujimart-freshscan-toan-bo-${dateStr}.xlsx`);
      showToast("Đã xuất toàn bộ dữ liệu ra file Excel (.xlsx)!");
    } catch {
      showToast("Không thể xuất file Excel toàn bộ dữ liệu", undefined, {
        isError: true,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const opacityPercent = Math.round(form.bgOpacity * 100);

  const overlayMessage = saving
    ? "Đang lưu cài đặt FujiMart..."
    : restoring
      ? "Đang khôi phục dữ liệu từ JSON..."
      : backingUp
        ? "Đang tạo bản sao lưu JSON..."
        : exportingExcel
          ? "Đang xuất toàn bộ dữ liệu ra Excel..."
          : "Đang xử lý...";

  if (loading) {
    return <FujiPageLoader message="Đang tải cài đặt FujiMart..." />;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 pb-8">
      <FujiOverlayLoader
        show={saving || backingUp || restoring || exportingExcel}
        message={overlayMessage}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-[#FDF6EC]">
            Cài đặt hệ thống FujiMart
          </h1>
          <p className="text-sm text-[#E6D5C3] mt-1">
            Tùy chỉnh giao diện gỗ trầm ấm, máy quét mã vạch, chế độ kho lạnh và sao lưu dữ liệu.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || loading}
          className="fuji-btn-primary shrink-0"
        >
          {saving ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          <span>{saving ? "Đang lưu..." : "Lưu cài đặt"}</span>
        </button>
      </div>

      {/* 1. Thông tin siêu thị */}
      <section className="fuji-card p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="w-10 h-10 rounded-xl bg-[#4DA32F]/15 text-[#3E8724] flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#2A1A10]">
              Thông tin siêu thị
            </h2>
            <p className="text-xs text-[#6B5344]">
              Hiển thị trên thanh menu, đầu trang điện thoại và báo cáo xuất file.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-[#2A1A10]">Tên siêu thị</span>
            <input
              type="text"
              className="fuji-input"
              value={form.storeName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, storeName: e.target.value }))
              }
              placeholder="FujiMart — Fresh Everyday"
              required
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-bold text-[#2A1A10]">
              Chi nhánh / Khu vực
            </span>
            <input
              type="text"
              className="fuji-input"
              value={form.branchName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, branchName: e.target.value }))
              }
              placeholder="Khu Đông – Mát"
              required
            />
          </label>
        </div>
      </section>

      {/* 2. Giao diện & Trải nghiệm */}
      <section className="fuji-card p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F58220]/15 text-[#DE6E12] flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2A1A10]">
                Giao diện &amp; Trải nghiệm
              </h2>
              <p className="text-xs text-[#6B5344]">
                Kéo thanh trượt để xem trước trực tiếp nền FujiMart phía sau.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAppearance}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9C3AC] bg-[#FAF3E8] hover:bg-[#F2E5D3] text-xs font-bold text-[#2A1A10] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định giao diện</span>
          </button>
        </div>

        {/* Hình nền website tùy chỉnh */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#2A1A10]">
                Hình nền website tùy chỉnh
              </h3>
              <p className="text-xs text-[#6B5344]">
                Tải ảnh siêu thị hoặc hình nền tùy ý (tự nén WebP 1440px nhẹ mượt) và chọn cách co giãn khung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploadingBg}
                onClick={() => bgFileInputRef.current?.click()}
                className="fuji-btn-primary text-xs sm:text-sm min-h-[42px] px-3.5 py-2"
              >
                {uploadingBg ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
                <span>
                  {uploadingBg ? "Đang nén ảnh..." : "Chọn / Tải ảnh nền mới"}
                </span>
              </button>
              <input
                ref={bgFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleBgImageUpload(e)}
              />

              <button
                type="button"
                disabled={!customBgImage}
                onClick={handleResetDefaultBg}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9C3AC] bg-white hover:bg-[#F2E5D3] text-xs font-bold text-[#2A1A10] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[42px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Dùng ảnh FujiMart mặc định</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Fit & Position options */}
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#5B4333]">
                  Chế độ co giãn ảnh
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "cover", label: "Phủ kín (Cover)" },
                      { value: "contain", label: "Vừa khung (Contain)" },
                      { value: "fill", label: "Kéo đầy khung (Fill 100%)" },
                      { value: "repeat", label: "Lặp gạch (Repeat)" },
                    ] as const
                  ).map((opt) => {
                    const active = bgFit === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            extra: { ...(prev.extra ?? {}), bgFit: opt.value },
                          }))
                        }
                        className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? "bg-[#F58220] border-[#DE6E12] text-white shadow-sm"
                            : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFF2E4]"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#5B4333]">
                  Vị trí căn ảnh
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: "center", label: "Giữa (Center)" },
                      { value: "top", label: "Trên (Top)" },
                      { value: "bottom", label: "Dưới (Bottom)" },
                    ] as const
                  ).map((opt) => {
                    const active = bgPosition === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            extra: {
                              ...(prev.extra ?? {}),
                              bgPosition: opt.value,
                            },
                          }))
                        }
                        className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-center transition-all cursor-pointer ${
                          active
                            ? "bg-[#4DA32F] border-[#3E8724] text-white shadow-sm"
                            : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#EFF9EB]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live 16:9 Preview Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide text-[#5B4333] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F58220]" />
                  <span>Xem trước trực tiếp hình nền (16:9)</span>
                </span>
                <span className="text-[11px] font-bold text-[#6B5344]">
                  {customBgImage ? "Ảnh tùy chỉnh" : "Ảnh FujiMart mặc định"}
                </span>
              </div>

              <div className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#4B3426] bg-[#231710] shadow-inner">
                <div
                  className="absolute inset-0 transition-all duration-200"
                  style={{
                    backgroundImage: `url("${previewBgUrl}")`,
                    backgroundSize: previewBgSize,
                    backgroundPosition: bgPosition,
                    backgroundRepeat: previewBgRepeat,
                    opacity: form.bgOpacity,
                    filter: `blur(${form.bgBlur}px)`,
                    transform: bgFit === "cover" ? "scale(1.06)" : "none",
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#231710]/55 via-[#2E1F16]/40 to-[#231710]/70" />
                <div className="relative z-10 h-full flex flex-col justify-between p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#2C1D14]/90 border border-[#F58220]/60 text-[11px] font-bold text-[#FDF6EC]">
                      {form.storeName || "FujiMart"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-black/55 text-[10px] font-bold text-[#E6D5C3]">
                      {bgFit.toUpperCase()} • {bgPosition} • {opacityPercent}% • {form.bgBlur}px
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FFFBF5]/95 border border-[#E6D5C3] px-3 py-2 text-[#2A1A10] shadow-md max-w-[230px]">
                    <div className="text-[11px] font-black">Thẻ nội dung mẫu</div>
                    <div className="text-[10px] text-[#6B5344]">
                      Kiểm tra độ nổi bật chữ trên nền
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Opacity slider */}
          <div className="fuji-card-soft p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#2A1A10]">
                Độ hiển thị ảnh nền
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2C1D14] text-[#FDF6EC] text-xs font-bold">
                {opacityPercent}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              step={1}
              value={opacityPercent}
              onChange={(e) => handleOpacityChange(Number(e.target.value))}
              className="w-full accent-[#F58220] h-3 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-[#6B5344]">
              <span>0% (Ẩn ảnh)</span>
              <span>25% (Mặc định)</span>
              <span>80% (Rõ nhất)</span>
            </div>
          </div>

          {/* Blur slider */}
          <div className="fuji-card-soft p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#2A1A10]">
                Độ nhòe ảnh nền
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#2C1D14] text-[#FDF6EC] text-xs font-bold">
                {form.bgBlur}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={16}
              step={1}
              value={form.bgBlur}
              onChange={(e) => handleBlurChange(Number(e.target.value))}
              className="w-full accent-[#4DA32F] h-3 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-[#6B5344]">
              <span>0px (Nét)</span>
              <span>6px (Mặc định)</span>
              <span>16px (Nhòe mịn)</span>
            </div>
          </div>
        </div>

        {/* Button size */}
        <div className="space-y-2">
          <div className="text-sm font-bold text-[#2A1A10]">Cỡ nút bấm thao tác</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {BUTTON_SIZE_OPTIONS.map((opt) => {
              const selected = form.buttonSize === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, buttonSize: opt.value }))
                  }
                  className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                    selected
                      ? "border-[#F58220] bg-[#FFF2E4] shadow-sm"
                      : "border-[#E6D5C3] bg-[#FAF3E8] hover:border-[#C9AE94]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#2A1A10]">
                      {opt.label}
                    </span>
                    {selected && (
                      <span className="w-5 h-5 rounded-full bg-[#F58220] text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6B5344] mt-1">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cold room glove mode */}
        <label className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] cursor-pointer">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
              <Snowflake className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm text-[#2A1A10]">
                Chế độ Kho lạnh đeo găng tay
              </div>
              <p className="text-xs text-[#6B5344] mt-0.5">
                Phóng to chiều cao nút bấm và ô nhập liệu để nhân viên chạm chính xác khi đeo găng tay lạnh.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={form.coldRoomMode}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, coldRoomMode: e.target.checked }))
            }
            className="w-6 h-6 accent-[#4DA32F] shrink-0 cursor-pointer"
          />
        </label>
      </section>

      {/* 3. Cài đặt Quét mã & Nghiệp vụ */}
      <section className="fuji-card p-5 md:p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="w-10 h-10 rounded-xl bg-[#F58220]/15 text-[#DE6E12] flex items-center justify-center">
            <ScanBarcode className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#2A1A10]">
              Cài đặt Quét mã &amp; Nghiệp vụ
            </h2>
            <p className="text-xs text-[#6B5344]">
              Phản hồi âm thanh/rung, ngưỡng báo date mặc định và các chuẩn mã vạch được nhận diện.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] cursor-pointer">
            <div className="flex items-center gap-3">
              <Volume2 className="w-5 h-5 text-[#4DA32F] shrink-0" />
              <div>
                <div className="font-bold text-sm text-[#2A1A10]">Âm thanh bíp</div>
                <div className="text-xs text-[#6B5344]">Phát tiếng bíp khi quét trúng mã</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.soundEnabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, soundEnabled: e.target.checked }))
              }
              className="w-6 h-6 accent-[#4DA32F] shrink-0 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] cursor-pointer">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-[#F58220] shrink-0" />
              <div>
                <div className="font-bold text-sm text-[#2A1A10]">Rung điện thoại</div>
                <div className="text-xs text-[#6B5344]">Rung nhẹ xác nhận trên thiết bị di động</div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.vibrateEnabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, vibrateEnabled: e.target.checked }))
              }
              className="w-6 h-6 accent-[#4DA32F] shrink-0 cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div className="p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] space-y-2.5">
            <label className="block space-y-1">
              <span className="text-sm font-bold text-[#2A1A10]">
                Ngưỡng ngày báo date mặc định (ngày trước Ngày thu hàng)
              </span>
              <input
                type="number"
                min={0}
                max={365}
                className="fuji-input"
                value={form.defaultAlertDays}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    defaultAlertDays: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {[3, 5, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, defaultAlertDays: d }))
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    form.defaultAlertDays === d
                      ? "bg-[#F58220] border-[#DE6E12] text-white"
                      : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFF2E4]"
                  }`}
                >
                  {d} ngày
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] cursor-pointer h-full">
            <div className="flex items-start gap-3">
              <Layers className="w-5 h-5 text-[#F58220] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-sm text-[#2A1A10]">
                  Tự động gợi ý gộp lô trùng HSD
                </div>
                <p className="text-xs text-[#6B5344] mt-0.5">
                  Khi nhập thêm lô cùng sản phẩm và trùng ngày hết hạn, hệ thống gợi ý cộng dồn số lượng thay vì tách dòng.
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.autoMergeSameExp}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  autoMergeSameExp: e.target.checked,
                }))
              }
              className="w-6 h-6 accent-[#4DA32F] shrink-0 cursor-pointer"
            />
          </label>
        </div>

        {/* Barcode formats */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold text-[#2A1A10]">
            Chuẩn mã vạch được bật khi quét camera
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {BARCODE_FORMAT_OPTIONS.map((fmt) => {
              const checked = form.barcodeFormats.includes(fmt.id);
              return (
                <label
                  key={fmt.id}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-colors ${
                    checked
                      ? "border-[#4DA32F] bg-[#EFF9EB]"
                      : "border-[#E6D5C3] bg-[#FAF3E8]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleBarcodeFormat(fmt.id)}
                    className="w-5 h-5 mt-0.5 accent-[#4DA32F] shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#2A1A10]">{fmt.label}</div>
                    <div className="text-xs text-[#6B5344]">{fmt.hint}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3b. Quy tắc tự động tính Ngày thu hàng theo vòng đời (NSX → HSD) */}
      <section className="fuji-card p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2A1A10]">
                Quy tắc tự động tính Ngày thu hàng theo vòng đời (NSX → HSD)
              </h2>
              <p className="text-xs text-[#6B5344]">
                Khi lô có NSX &amp; HSD, hệ thống tự tính vòng đời và suy ra số ngày phải thu hàng khỏi quầy trước HSD. Phương án xử lý sẽ tính từ ngày thu hàng đổ về.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetPullRules}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D9C3AC] bg-[#FAF3E8] hover:bg-[#F2E5D3] text-xs font-bold text-[#2A1A10] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mặc định (1 / 2 / 3 ngày)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {pullRules.map((rule, idx) => {
            const title =
              rule.maxShelfLifeDays === 29
                ? "Vòng đời ngắn (< 30 ngày)"
                : rule.maxShelfLifeDays === 45
                  ? "Vòng đời trung bình (30 – 45 ngày)"
                  : "Vòng đời dài (> 45 ngày)";
            const hint =
              rule.maxShelfLifeDays === 29
                ? "Mặc định: Thu trước HSD 1 ngày"
                : rule.maxShelfLifeDays === 45
                  ? "Mặc định: Thu trước HSD 2 ngày"
                  : "Mặc định: Thu trước HSD 3 ngày";

            return (
              <div
                key={rule.maxShelfLifeDays ?? "unlimited"}
                className="p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#2A1A10]">
                    {title}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-black">
                    Thu trước {rule.pullDaysBefore} ngày
                  </span>
                </div>
                <p className="text-xs text-[#6B5344]">{hint}</p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={rule.pullDaysBefore}
                    onChange={(e) => updatePullRuleDays(idx, Number(e.target.value))}
                    className="fuji-input max-w-[140px] font-bold"
                  />
                  <span className="text-xs font-semibold text-[#6B5344]">
                    ngày trước HSD
                  </span>
                </div>
              </div>
            );
          })}

          {/* Fallback when no MFG date */}
          <div className="p-4 rounded-2xl border-2 border-[#F58220]/40 bg-[#FFF7ED] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[#2A1A10]">
                Mặc định khi không có NSX
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#F58220] text-white text-xs font-black">
                Thu trước {defaultPullDays} ngày
              </span>
            </div>
            <p className="text-xs text-[#6B5344]">
              Áp dụng khi sản phẩm &amp; NCC đều chưa cấu hình riêng và lô không có NSX.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="number"
                min={0}
                max={90}
                value={defaultPullDays}
                onChange={(e) => updateDefaultPullDays(Number(e.target.value))}
                className="fuji-input max-w-[140px] font-bold"
              />
              <span className="text-xs font-semibold text-[#6B5344]">
                ngày trước HSD
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Sao lưu & Khôi phục dữ liệu */}
      <section className="fuji-card p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="w-10 h-10 rounded-xl bg-[#4DA32F]/15 text-[#3E8724] flex items-center justify-center">
            <DatabaseBackup className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#2A1A10]">
              Sao lưu &amp; Khôi phục dữ liệu
            </h2>
            <p className="text-xs text-[#6B5344]">
              Tải bản sao lưu toàn bộ bảng dữ liệu (NCC, sản phẩm, lô HSD, hàng chờ, cột động, sơ đồ 2D, cài đặt).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={backingUp}
            onClick={handleDownloadJsonBackup}
            className="fuji-btn-green w-full"
          >
            {backingUp ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Download className="w-5 h-5" />
            )}
            <span>Tải file JSON Backup</span>
          </button>

          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="fuji-btn-wood w-full"
          >
            {restoring ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Upload className="w-5 h-5" />
            )}
            <span>{restoring ? "Đang khôi phục..." : "Chọn JSON để Khôi phục"}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleRestoreFile}
          />

          <button
            type="button"
            disabled={exportingExcel}
            onClick={handleExportAllExcel}
            className="fuji-btn-primary w-full"
          >
            {exportingExcel ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-5 h-5" />
            )}
            <span>Xuất Excel (.xlsx) nhiều sheet</span>
          </button>
        </div>

        {restoreReport && (
          <div className="p-4 rounded-2xl bg-[#EFF9EB] border border-[#4DA32F]/40 text-[#1F4B11] text-sm space-y-2">
            <div className="font-bold">
              Kết quả khôi phục: {restoreReport.totalRestored} bản ghi đã được cập nhật/thêm mới an toàn.
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
              {Object.entries(restoreReport.restored).map(([k, count]) => (
                <div
                  key={k}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-[#4DA32F]/25 flex justify-between gap-2"
                >
                  <span className="font-semibold truncate">{k}</span>
                  <span className="font-black">{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 4b. Thùng rác & Lưu trữ tạm */}
      <section className="fuji-card p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6D5C3] pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#2A1A10]">
                Thùng rác &amp; Lưu trữ tạm
              </h2>
              <p className="text-xs text-[#6B5344]">
                Cấu hình thời hạn tự động dọn mục đã xóa và giới hạn dung lượng lưu trữ của Thùng rác.
              </p>
            </div>
          </div>

          <Link
            href="/trash"
            className="fuji-btn-wood text-sm min-h-[42px] px-4 py-2"
          >
            <Trash2 className="w-4 h-4 text-[#F58220]" />
            <span>Mở Thùng rác</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Thời hạn tự động xóa */}
          <div className="p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] space-y-3">
            <div>
              <div className="text-sm font-bold text-[#2A1A10]">
                Thời hạn giữ dữ liệu trong Thùng rác
              </div>
              <p className="text-xs text-[#6B5344] mt-0.5">
                Sau số ngày này kể từ lúc xóa, mục trong thùng rác sẽ tự động được dọn sạch.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 7, label: "7 ngày" },
                { value: 30, label: "30 ngày (mặc định)" },
                { value: 60, label: "60 ngày" },
                { value: 0, label: "Không tự xóa (0)" },
              ].map((opt) => {
                const selected = trashRetentionDays === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateTrashRetentionDays(opt.value)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
                      selected
                        ? "bg-[#F58220] border-[#DE6E12] text-white shadow-sm"
                        : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#FFF2E4]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="number"
                min={0}
                max={3650}
                value={trashRetentionDays}
                onChange={(e) =>
                  updateTrashRetentionDays(Number(e.target.value))
                }
                className="fuji-input max-w-[140px] font-bold"
              />
              <span className="text-xs font-semibold text-[#6B5344]">
                ngày (0 = giữ vô thời hạn)
              </span>
            </div>
          </div>

          {/* Giới hạn dung lượng */}
          <div className="p-4 rounded-2xl border border-[#E6D5C3] bg-[#FAF3E8] space-y-3">
            <div>
              <div className="text-sm font-bold text-[#2A1A10]">
                Giới hạn dung lượng Thùng rác (MB)
              </div>
              <p className="text-xs text-[#6B5344] mt-0.5">
                Ngưỡng dung lượng tối đa dùng để cảnh báo và theo dõi trên thanh mức chứa. Mặc định 50 MB.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={10240}
                value={trashMaxSizeMB}
                onChange={(e) => updateTrashMaxSizeMB(Number(e.target.value))}
                className="fuji-input max-w-[160px] font-bold"
              />
              <span className="text-sm font-bold text-[#2A1A10]">MB</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {[20, 50, 100, 250].map((mb) => (
                <button
                  key={mb}
                  type="button"
                  onClick={() => updateTrashMaxSizeMB(mb)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    trashMaxSizeMB === mb
                      ? "bg-[#4DA32F] border-[#3E8724] text-white"
                      : "bg-white border-[#D9C3AC] text-[#2A1A10] hover:bg-[#EFF9EB]"
                  }`}
                >
                  {mb} MB{mb === 50 ? " (Mặc định)" : ""}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Ghi chú bảo mật đang tạm tắt */}
      <section className="fuji-card p-5 md:p-6 border-l-4 border-l-[#F58220]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF2E4] text-[#DE6E12] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#2A1A10]">
              Ghi chú bảo mật &amp; Phân quyền
            </h2>
            <p className="text-sm text-[#4B3426] leading-relaxed">
              Chế độ đăng nhập và phân quyền tài khoản (<code className="px-1.5 py-0.5 rounded bg-[#FAF3E8] border border-[#E6D5C3] text-xs font-mono">disableAuth = true</code>) hiện đang{" "}
              <strong>tạm tắt</strong> để nhân viên siêu thị FujiMart thao tác nhanh trên điện thoại quét mã mà không cần đăng nhập lại nhiều lần. Trang Phân quyền (<code className="px-1.5 py-0.5 rounded bg-[#FAF3E8] border border-[#E6D5C3] text-xs font-mono">/users</code>) đã được ẩn khỏi menu chính.
            </p>
          </div>
        </div>
      </section>

      {/* Bottom Save Button */}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || loading}
          className="fuji-btn-primary w-full sm:w-auto"
        >
          {saving ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          <span>{saving ? "Đang lưu cài đặt..." : "Lưu toàn bộ cài đặt"}</span>
        </button>
      </div>
    </form>
  );
}
