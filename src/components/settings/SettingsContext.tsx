"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CheckCircle2, RotateCcw, X, AlertTriangle, Loader2 } from "lucide-react";

export type ButtonSize = "normal" | "large" | "xl";

export interface AppSettingsDto {
  id: string;
  storeName: string;
  branchName: string;
  bgOpacity: number;
  bgBlur: number;
  buttonSize: ButtonSize;
  coldRoomMode: boolean;
  defaultAlertDays: number;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  autoMergeSameExp: boolean;
  barcodeFormats: string[];
  disableAuth: boolean;
  extra: Record<string, unknown>;
  updatedAt?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettingsDto = {
  id: "default",
  storeName: "FujiMart — Fresh Everyday",
  branchName: "Khu Đông – Mát",
  bgOpacity: 0.18,
  bgBlur: 6,
  buttonSize: "large",
  coldRoomMode: false,
  defaultAlertDays: 7,
  soundEnabled: true,
  vibrateEnabled: true,
  autoMergeSameExp: true,
  barcodeFormats: [
    "ean_13",
    "ean_8",
    "upc_a",
    "upc_e",
    "code_128",
    "itf",
    "qr_code",
  ],
  disableAuth: true,
  extra: {},
};

const STORAGE_KEY = "fujimart-freshscan-settings-v1";
const UNDO_TOAST_DURATION_MS = 8000;
const NORMAL_TOAST_DURATION_MS = 4500;

interface ToastItem {
  id: string;
  message: string;
  undoAuditLogId?: string;
  isError?: boolean;
  undoing?: boolean;
}

interface SettingsContextValue {
  settings: AppSettingsDto;
  loading: boolean;
  saving: boolean;
  isOnline: boolean;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettingsDto>) => Promise<AppSettingsDto | null>;
  previewAppearance: (bgOpacity: number, bgBlur: number) => void;
  showToast: (message: string, undoAuditLogId?: string, options?: { isError?: boolean }) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function normalizeSettings(raw: Partial<AppSettingsDto> | null | undefined): AppSettingsDto {
  if (!raw) return DEFAULT_APP_SETTINGS;
  const buttonSize: ButtonSize =
    raw.buttonSize === "normal" || raw.buttonSize === "large" || raw.buttonSize === "xl"
      ? raw.buttonSize
      : DEFAULT_APP_SETTINGS.buttonSize;

  return {
    ...DEFAULT_APP_SETTINGS,
    ...raw,
    buttonSize,
    bgOpacity:
      typeof raw.bgOpacity === "number" && !Number.isNaN(raw.bgOpacity)
        ? Math.min(1, Math.max(0, raw.bgOpacity))
        : DEFAULT_APP_SETTINGS.bgOpacity,
    bgBlur:
      typeof raw.bgBlur === "number" && !Number.isNaN(raw.bgBlur)
        ? Math.min(32, Math.max(0, Math.round(raw.bgBlur)))
        : DEFAULT_APP_SETTINGS.bgBlur,
    defaultAlertDays:
      typeof raw.defaultAlertDays === "number" && !Number.isNaN(raw.defaultAlertDays)
        ? Math.max(0, Math.round(raw.defaultAlertDays))
        : DEFAULT_APP_SETTINGS.defaultAlertDays,
    barcodeFormats: Array.isArray(raw.barcodeFormats)
      ? raw.barcodeFormats.filter((x): x is string => typeof x === "string")
      : DEFAULT_APP_SETTINGS.barcodeFormats,
    extra:
      raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra)
        ? raw.extra
        : {},
  };
}

function applyDocumentStyles(s: AppSettingsDto) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--fuji-bg-opacity", String(s.bgOpacity));
  root.style.setProperty("--fuji-bg-blur", `${s.bgBlur}px`);
  root.dataset.buttonSize = s.buttonSize;
  root.dataset.coldRoom = s.coldRoomMode ? "true" : "false";
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettingsDto>(DEFAULT_APP_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, undoAuditLogId?: string, options?: { isError?: boolean }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const duration = undoAuditLogId ? UNDO_TOAST_DURATION_MS : NORMAL_TOAST_DURATION_MS;

      setToasts((prev) => [
        ...prev.slice(-2),
        { id, message, undoAuditLogId, isError: options?.isError },
      ]);

      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const handleUndo = useCallback(
    async (toast: ToastItem) => {
      if (!toast.undoAuditLogId || toast.undoing) return;

      const existingTimer = timersRef.current.get(toast.id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        timersRef.current.delete(toast.id);
      }

      setToasts((prev) =>
        prev.map((t) => (t.id === toast.id ? { ...t, undoing: true } : t))
      );

      try {
        const res = await fetch(`/api/audit-logs/${toast.undoAuditLogId}/undo`, {
          method: "POST",
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
        if (!res.ok) {
          dismissToast(toast.id);
          showToast(data.error || "Không thể hoàn tác thao tác này", undefined, {
            isError: true,
          });
          return;
        }
        dismissToast(toast.id);
        showToast(data.message || "Đã hoàn tác thao tác thành công!");
      } catch {
        dismissToast(toast.id);
        showToast("Lỗi kết nối khi hoàn tác", undefined, { isError: true });
      }
    },
    [dismissToast, showToast]
  );

  const previewAppearance = useCallback((bgOpacity: number, bgBlur: number) => {
    if (typeof document === "undefined") return;
    document.documentElement.style.setProperty("--fuji-bg-opacity", String(bgOpacity));
    document.documentElement.style.setProperty("--fuji-bg-blur", `${bgBlur}px`);
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { setting?: Partial<AppSettingsDto> };
      if (data.setting) {
        const normalized = normalizeSettings(data.setting);
        setSettings(normalized);
        applyDocumentStyles(normalized);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch {
      // Keep cached/default settings when offline
    } finally {
      setLoading(false);
    }
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettingsDto>): Promise<AppSettingsDto | null> => {
      const optimistic = normalizeSettings({ ...settings, ...patch });
      setSettings(optimistic);
      applyDocumentStyles(optimistic);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(optimistic));
      } catch {
        // Ignore storage quota errors
      }

      setSaving(true);
      try {
        const res = await fetch("/api/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await res.json().catch(() => ({}))) as {
          setting?: Partial<AppSettingsDto>;
          error?: string;
        };
        if (!res.ok || !data.setting) {
          showToast(data.error || "Không thể lưu cài đặt lên máy chủ", undefined, {
            isError: true,
          });
          return null;
        }
        const saved = normalizeSettings(data.setting);
        setSettings(saved);
        applyDocumentStyles(saved);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        } catch {
          // Ignore storage quota errors
        }
        return saved;
      } catch {
        showToast("Mất kết nối — cài đặt mới chỉ lưu tạm trên thiết bị", undefined, {
          isError: true,
        });
        return null;
      } finally {
        setSaving(false);
      }
    },
    [settings, showToast]
  );

  // Instant load from localStorage + fetch fresh from API on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          const parsed = normalizeSettings(JSON.parse(cached) as Partial<AppSettingsDto>);
          setSettings(parsed);
          applyDocumentStyles(parsed);
        } else {
          applyDocumentStyles(DEFAULT_APP_SETTINGS);
        }
      } catch {
        applyDocumentStyles(DEFAULT_APP_SETTINGS);
      }
      void refreshSettings();
    });
    return () => {
      active = false;
    };
  }, [refreshSettings]);

  // Keep CSS variables synced whenever settings change
  useEffect(() => {
    applyDocumentStyles(settings);
  }, [settings]);

  // Cleanup toast timers on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      loading,
      saving,
      isOnline,
      refreshSettings,
      updateSettings,
      previewAppearance,
      showToast,
    }),
    [
      settings,
      loading,
      saving,
      isOnline,
      refreshSettings,
      updateSettings,
      previewAppearance,
      showToast,
    ]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}

      {/* Global Undo Toast Container */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-24 md:bottom-6 right-4 left-4 md:left-auto z-50 flex flex-col gap-2.5 md:max-w-md pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl shadow-2xl border transition-all ${
                toast.isError
                  ? "bg-[#3A1614] border-red-500/60 text-[#FDF6EC]"
                  : "bg-[#2C1D14] border-[#F58220]/60 text-[#FDF6EC]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {toast.isError ? (
                  <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-[#5CC438] shrink-0" />
                )}
                <span className="text-sm font-semibold leading-snug break-words">
                  {toast.message}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {toast.undoAuditLogId && (
                  <button
                    type="button"
                    disabled={toast.undoing}
                    onClick={() => void handleUndo(toast)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F58220] hover:bg-[#DE6E12] text-white text-xs font-bold shadow cursor-pointer disabled:opacity-60"
                  >
                    {toast.undoing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>Hoàn tác</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="p-1.5 rounded-lg text-[#FDF6EC]/70 hover:text-[#FDF6EC] hover:bg-white/10"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings phải được gọi bên trong <SettingsProvider>");
  }
  return ctx;
}

export function useUndoToast() {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useUndoToast phải được gọi bên trong <SettingsProvider>");
  }
  return { showToast: ctx.showToast };
}
