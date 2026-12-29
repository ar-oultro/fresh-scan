"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Coins,
  FileText,
  Hash,
  History,
  Image as ImageIcon,
  KeyRound,
  ListChecks,
  ListFilter,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Shield,
  SlidersHorizontal,
  ToggleLeft,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { cn, formatDateTime } from "@/lib/utils";

type FieldScope =
  | "CATALOG"
  | "PRODUCT"
  | "PENDING"
  | "SUPPLIER"
  | "HANDLING_RULE";

type TabId = FieldScope | "AUDIT_LOG";

type FieldType =
  | "TEXT"
  | "LONG_TEXT"
  | "RICH_TEXT"
  | "NUMBER"
  | "DATE"
  | "DATETIME"
  | "MFG_DURATION"
  | "SELECT"
  | "MULTI_SELECT"
  | "BOOLEAN"
  | "IMAGE"
  | "MAP_ZONES"
  | "CURRENCY"
  | "PHONE"
  | "BARCODE";

interface CustomFieldItem {
  id: string;
  scope: FieldScope;
  key: string;
  label: string;
  fieldType: FieldType;
  options: unknown;
  config: Record<string, unknown>;
  defaultValue: string | null;
  isSystem: boolean;
  isKey: boolean;
  isRequired: boolean;
  showOnScan: boolean;
  showInTable: boolean;
  sortOrder: number;
  createdAt: string;
}

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  beforeData: unknown;
  afterData: unknown;
  undone: boolean;
  createdAt: string;
}

interface TabDef {
  id: TabId;
  label: string;
  shortDesc: string;
  badgeColor: string;
}

const TABS: TabDef[] = [
  {
    id: "CATALOG",
    label: "Danh mục SP (CATALOG)",
    shortDesc: "Cấu hình cột gốc của sản phẩm khi tạo mới và nhập Excel",
    badgeColor: "bg-orange-500",
  },
  {
    id: "PRODUCT",
    label: "Theo dõi HSD (PRODUCT)",
    shortDesc: "Cột hiển thị ở bảng Theo dõi HSD & khi quét kiểm date",
    badgeColor: "bg-emerald-600",
  },
  {
    id: "PENDING",
    label: "Hàng chờ xử lý (PENDING)",
    shortDesc: "Cột cho danh sách hàng đã thu về chờ xử lý cận date",
    badgeColor: "bg-amber-700",
  },
  {
    id: "SUPPLIER",
    label: "Nhà cung cấp (SUPPLIER)",
    shortDesc: "Thông tin liên hệ, đổi trả & số ngày báo date của NCC",
    badgeColor: "bg-orange-600",
  },
  {
    id: "HANDLING_RULE",
    label: "Phương án xử lý (HANDLING_RULE)",
    shortDesc: "Cấu hình cột cho quy tắc xử lý hàng cận date / hết hạn",
    badgeColor: "bg-emerald-700",
  },
  {
    id: "AUDIT_LOG",
    label: "Nhật ký thao tác & Hoàn tác (Audit Log)",
    shortDesc: "Theo dõi lịch sử thao tác và hoàn tác nhanh 1 chạm",
    badgeColor: "bg-amber-900",
  },
];

interface FieldTypeMeta {
  value: FieldType;
  label: string;
  desc: string;
  example: string;
  icon: React.ComponentType<{ className?: string }>;
}

const FIELD_TYPES: FieldTypeMeta[] = [
  {
    value: "TEXT",
    label: "Chữ ngắn",
    desc: "Văn bản 1 dòng cho tên, mã nội bộ",
    example: "VD: Sữa tươi 1L",
    icon: Type,
  },
  {
    value: "LONG_TEXT",
    label: "Đoạn văn dài",
    desc: "Nhiều dòng cho mô tả hoặc ghi chú dài",
    example: "VD: Lưu ý bảo quản...",
    icon: AlignLeft,
  },
  {
    value: "RICH_TEXT",
    label: "Văn bản định dạng",
    desc: "Ghi chú chi tiết hỗ trợ định dạng",
    example: "VD: Quy trình đổi trả",
    icon: FileText,
  },
  {
    value: "NUMBER",
    label: "Số",
    desc: "Số lượng, số ngày, chỉ số nguyên/lẻ",
    example: "VD: 24, 7",
    icon: Hash,
  },
  {
    value: "DATE",
    label: "Ngày",
    desc: "Bộ chọn ngày lịch cho HSD, NSX",
    example: "VD: 25/12/2026",
    icon: Calendar,
  },
  {
    value: "DATETIME",
    label: "Ngày & Giờ",
    desc: "Mốc thời gian chính xác đến phút",
    example: "VD: 25/12 14:30",
    icon: Clock,
  },
  {
    value: "MFG_DURATION",
    label: "NSX + Hạn dùng",
    desc: "Nhập NSX & thời hạn để tự tính HSD",
    example: "VD: NSX + 30 ngày",
    icon: CalendarClock,
  },
  {
    value: "SELECT",
    label: "Chọn 1 mục",
    desc: "Danh sách thả xuống chọn 1 giá trị",
    example: "VD: Tủ mát / Tủ đông",
    icon: ListFilter,
  },
  {
    value: "MULTI_SELECT",
    label: "Chọn nhiều mục",
    desc: "Gắn nhiều nhãn hoặc thuộc tính",
    example: "VD: Hàng lạnh, Dễ vỡ",
    icon: ListChecks,
  },
  {
    value: "BOOLEAN",
    label: "Đúng / Sai",
    desc: "Công tắc Bật/Tắt nhanh 1 chạm",
    example: "VD: Có đổi trả",
    icon: ToggleLeft,
  },
  {
    value: "IMAGE",
    label: "Hình ảnh",
    desc: "Chụp hoặc tải ảnh sản phẩm trực quan",
    example: "VD: Ảnh bao bì SP",
    icon: ImageIcon,
  },
  {
    value: "MAP_ZONES",
    label: "Vị trí sơ đồ 2D",
    desc: "Liên kết khu vực/kệ trên sơ đồ cửa hàng",
    example: "VD: Quầy Mát A2",
    icon: MapPin,
  },
  {
    value: "CURRENCY",
    label: "Tiền tệ (VNĐ)",
    desc: "Giá bán, giá vốn tự định dạng tiền",
    example: "VD: 45.000 ₫",
    icon: Coins,
  },
  {
    value: "PHONE",
    label: "Số điện thoại",
    desc: "Số liên hệ có nút gọi nhanh",
    example: "VD: 0901 234 567",
    icon: Phone,
  },
  {
    value: "BARCODE",
    label: "Mã vạch",
    desc: "Quét EAN-13, QR, Code-128 bằng camera",
    example: "VD: 8934563138165",
    icon: ScanBarcode,
  },
];

const FIELD_TYPE_MAP = Object.fromEntries(
  FIELD_TYPES.map((t) => [t.value, t])
) as Record<FieldType, FieldTypeMeta>;

const UNDOABLE_ACTIONS = new Set([
  "BATCH_SOLD_OUT",
  "BATCH_PULL",
  "PENDING_UPDATE",
]);

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  BATCH_SOLD_OUT: {
    label: "Đánh dấu bán hết",
    color: "bg-amber-100 text-amber-900 border-amber-300",
  },
  BATCH_PULL: {
    label: "Thu hàng cận date",
    color: "bg-orange-100 text-orange-900 border-orange-300",
  },
  PENDING_UPDATE: {
    label: "Cập nhật hàng chờ",
    color: "bg-emerald-100 text-emerald-900 border-emerald-300",
  },
  BATCH_CREATE: {
    label: "Tạo lô hàng",
    color: "bg-sky-100 text-sky-900 border-sky-300",
  },
  BATCH_MERGE: {
    label: "Gộp lô hàng",
    color: "bg-indigo-100 text-indigo-900 border-indigo-300",
  },
  PRODUCT_DELETE: {
    label: "Xóa sản phẩm",
    color: "bg-red-100 text-red-900 border-red-300",
  },
  IMPORT: {
    label: "Nhập dữ liệu",
    color: "bg-slate-100 text-slate-800 border-slate-300",
  },
};

function toSlugPreview(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || ""
  );
}

function normalizeOptionsToStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        return String(obj.label ?? obj.value ?? "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

export default function AdminCenterPage() {
  const [activeTab, setActiveTab] = useState<TabId>("CATALOG");
  const [fields, setFields] = useState<CustomFieldItem[]>([]);
  const [loadingFields, setLoadingFields] = useState(true);

  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<"ALL" | "UNDOABLE" | "UNDONE">("ALL");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Add/Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<CustomFieldItem | null>(null);
  const [formLabel, setFormLabel] = useState("");
  const [formKey, setFormKey] = useState("");
  const [formType, setFormType] = useState<FieldType>("TEXT");
  const [formOptionsText, setFormOptionsText] = useState("");
  const [formDefaultValue, setFormDefaultValue] = useState("");
  const [formRequired, setFormRequired] = useState(false);
  const [formShowInTable, setFormShowInTable] = useState(true);
  const [formShowOnScan, setFormShowOnScan] = useState(true);
  const [savingForm, setSavingForm] = useState(false);

  // Confirm switch-key modal
  const [keyCandidate, setKeyCandidate] = useState<CustomFieldItem | null>(null);
  const [switchingKey, setSwitchingKey] = useState(false);

  // Busy states for reorder/toggle/delete
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const notify = useCallback((type: "success" | "error", message: string) => {
    setFeedback({ type, message });
  }, []);

  const loadFields = useCallback(
    async (scope: FieldScope) => {
      setLoadingFields(true);
      try {
        const res = await fetch(`/api/custom-fields?scope=${scope}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Không thể tải danh sách cột");
        }
        setFields(data.items ?? []);
      } catch (err) {
        notify(
          "error",
          err instanceof Error ? err.message : "Lỗi tải danh sách cột"
        );
      } finally {
        setLoadingFields(false);
      }
    },
    [notify]
  );

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch("/api/audit-logs?limit=50", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể tải nhật ký thao tác");
      }
      setAuditLogs(data.items ?? []);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Lỗi tải nhật ký thao tác"
      );
    } finally {
      setLoadingLogs(false);
    }
  }, [notify]);

  useEffect(() => {
    let cancelled = false;

    if (activeTab === "AUDIT_LOG") {
      fetch("/api/audit-logs?limit=50", { cache: "no-store" })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Không thể tải nhật ký thao tác");
          }
          if (!cancelled) {
            setAuditLogs(data.items ?? []);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            notify(
              "error",
              err instanceof Error ? err.message : "Lỗi tải nhật ký thao tác"
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingLogs(false);
          }
        });
    } else {
      fetch(`/api/custom-fields?scope=${activeTab}`, { cache: "no-store" })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Không thể tải danh sách cột");
          }
          if (!cancelled) {
            setFields(data.items ?? []);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            notify(
              "error",
              err instanceof Error ? err.message : "Lỗi tải danh sách cột"
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingFields(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeTab, notify]);

  const currentTabMeta = useMemo(
    () => TABS.find((t) => t.id === activeTab) ?? TABS[0],
    [activeTab]
  );

  const currentKeyField = useMemo(
    () => fields.find((f) => f.isKey) ?? null,
    [fields]
  );

  const openCreateModal = () => {
    setEditingField(null);
    setFormLabel("");
    setFormKey("");
    setFormType("TEXT");
    setFormOptionsText("");
    setFormDefaultValue("");
    setFormRequired(false);
    setFormShowInTable(true);
    setFormShowOnScan(true);
    setModalOpen(true);
  };

  const openEditModal = (field: CustomFieldItem) => {
    setEditingField(field);
    setFormLabel(field.label);
    setFormKey(field.key);
    setFormType(field.fieldType);
    setFormOptionsText(normalizeOptionsToStrings(field.options).join("\n"));
    setFormDefaultValue(field.defaultValue ?? "");
    setFormRequired(field.isRequired);
    setFormShowInTable(field.showInTable);
    setFormShowOnScan(field.showOnScan);
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === "AUDIT_LOG") return;
    if (!formLabel.trim()) {
      notify("error", "Vui lòng nhập tên cột");
      return;
    }

    const needsOptions = formType === "SELECT" || formType === "MULTI_SELECT";
    const parsedOptions = needsOptions
      ? formOptionsText
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : null;

    setSavingForm(true);
    try {
      if (editingField) {
        const payload: Record<string, unknown> = {
          label: formLabel.trim(),
          defaultValue: formDefaultValue.trim() ? formDefaultValue.trim() : null,
          isRequired: formRequired,
          showInTable: formShowInTable,
          showOnScan: formShowOnScan,
          ...(needsOptions ? { options: parsedOptions } : {}),
        };
        if (!editingField.isSystem) {
          payload.fieldType = formType;
        }

        const res = await fetch(`/api/custom-fields/${editingField.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Không thể cập nhật cột");
        }
        notify("success", `Đã cập nhật cột "${formLabel.trim()}"`);
      } else {
        const res = await fetch("/api/custom-fields", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope: activeTab,
            label: formLabel.trim(),
            ...(formKey.trim() ? { key: formKey.trim() } : {}),
            fieldType: formType,
            options: parsedOptions,
            defaultValue: formDefaultValue.trim() ? formDefaultValue.trim() : null,
            isRequired: formRequired,
            showInTable: formShowInTable,
            showOnScan: formShowOnScan,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Không thể tạo cột mới");
        }
        notify("success", `Đã thêm cột mới "${formLabel.trim()}"`);
      }

      setModalOpen(false);
      await loadFields(activeTab);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Lỗi lưu cột");
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleProp = async (
    field: CustomFieldItem,
    prop: "showInTable" | "showOnScan" | "isRequired"
  ) => {
    if (activeTab === "AUDIT_LOG") return;
    setBusyId(field.id);
    try {
      const res = await fetch(`/api/custom-fields/${field.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [prop]: !field[prop] }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể cập nhật trạng thái cột");
      }
      setFields((prev) =>
        prev.map((item) => (item.id === field.id ? data.item : item))
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Lỗi cập nhật trạng thái"
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    if (activeTab === "AUDIT_LOG") return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= fields.length) return;

    const reordered = [...fields];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const previous = fields;
    setFields(reordered.map((f, idx) => ({ ...f, sortOrder: idx })));
    setReordering(true);

    try {
      const res = await fetch("/api/custom-fields/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: reordered.map((f) => f.id) }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể đổi thứ tự cột");
      }
    } catch (err) {
      setFields(previous);
      notify("error", err instanceof Error ? err.message : "Lỗi đổi thứ tự cột");
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmSwitchKey = async () => {
    if (!keyCandidate || activeTab === "AUDIT_LOG") return;
    setSwitchingKey(true);
    try {
      const res = await fetch("/api/custom-fields/switch-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: activeTab,
          fieldId: keyCandidate.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể đổi cột Key");
      }
      notify(
        "success",
        `Đã đặt "${keyCandidate.label}" làm cột Key chính cho bảng ${activeTab}`
      );
      setKeyCandidate(null);
      await loadFields(activeTab);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Lỗi đổi cột Key");
    } finally {
      setSwitchingKey(false);
    }
  };

  const handleDeleteField = async (field: CustomFieldItem) => {
    if (activeTab === "AUDIT_LOG") return;
    if (field.isKey || field.isSystem) {
      notify(
        "error",
        "Không thể xóa cột Key chính hoặc cột hệ thống (chỉ có thể ẩn đi)"
      );
      return;
    }
    if (!confirm(`Bạn có chắc muốn xóa cột "${field.label}" (${field.key})?`)) {
      return;
    }
    setBusyId(field.id);
    try {
      const res = await fetch(`/api/custom-fields/${field.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể xóa cột");
      }
      notify("success", `Đã xóa cột "${field.label}"`);
      await loadFields(activeTab);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Lỗi xóa cột");
    } finally {
      setBusyId(null);
    }
  };

  const handleUndoLog = async (log: AuditLogItem) => {
    setUndoingId(log.id);
    try {
      const res = await fetch(`/api/audit-logs/${log.id}/undo`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Không thể hoàn tác thao tác này");
      }
      notify("success", `Đã hoàn tác: ${log.summary}`);
      await loadAuditLogs();
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Lỗi hoàn tác thao tác"
      );
    } finally {
      setUndoingId(null);
    }
  };

  const filteredLogs = useMemo(() => {
    if (logFilter === "UNDOABLE") {
      return auditLogs.filter(
        (l) => !l.undone && UNDOABLE_ACTIONS.has(l.action)
      );
    }
    if (logFilter === "UNDONE") {
      return auditLogs.filter((l) => l.undone);
    }
    return auditLogs;
  }, [auditLogs, logFilter]);

  return (
    <div className="space-y-5">
      {/* FujiMart Admin Header */}
      <div className="fuji-card bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-amber-200/80 dark:border-slate-800 shadow-sm p-5 md:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-700 text-white flex items-center justify-center shadow-sm shrink-0">
              <SlidersHorizontal className="w-6 h-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
                <span>FujiMart FreshScan Admin</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Orca-style Schema</span>
              </div>
              <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-50">
                Trung tâm Quản lý CRUD & Cột Hệ thống
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Tùy biến cột dữ liệu 15 kiểu biến, bảo vệ & chuyển đổi cột Key
                chính, sắp xếp thứ tự và hoàn tác nhật ký thao tác.
              </p>
            </div>
          </div>

          {activeTab !== "AUDIT_LOG" ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-5 h-5" />
              <span>+ Thêm cột mới</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              disabled={loadingLogs}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={cn("w-4 h-4", loadingLogs && "animate-spin")}
              />
              <span>Làm mới nhật ký</span>
            </button>
          )}
        </div>

        {/* Big Easy-to-Tap Tabs */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  if (tab.id === "AUDIT_LOG") {
                    setLoadingLogs(true);
                  } else {
                    setLoadingFields(true);
                  }
                  setActiveTab(tab.id);
                }}
                className={cn(
                  "flex items-center gap-3 text-left px-4 py-3 rounded-xl border-2 transition-all cursor-pointer min-h-[54px]",
                  active
                    ? "border-orange-500 bg-orange-50/90 dark:bg-orange-950/40 text-amber-950 dark:text-orange-100 shadow-sm"
                    : "border-amber-200/70 dark:border-slate-700 bg-amber-50/30 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-amber-400 hover:bg-amber-50/70"
                )}
              >
                <span
                  className={cn(
                    "w-7 h-7 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0",
                    active ? tab.badgeColor : "bg-amber-900/70 dark:bg-slate-600"
                  )}
                >
                  {idx + 1}
                </span>
                <span className="font-bold text-sm leading-snug">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={cn(
            "fuji-card rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium",
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200"
              : "bg-red-50 border-red-300 text-red-900 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200"
          )}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB CONTENT: DATA SCOPES (1-5) */}
      {activeTab !== "AUDIT_LOG" ? (
        <div className="fuji-card bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-amber-200/80 dark:border-slate-800 shadow-sm p-4 md:p-6 space-y-4">
          {/* Scope Info Strip */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-amber-200/60 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-amber-950 dark:text-slate-100">
                {currentTabMeta.label}
              </h2>
              <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400">
                {currentTabMeta.shortDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100/80 dark:bg-slate-800 text-amber-950 dark:text-amber-200 text-xs font-semibold border border-amber-300/70 dark:border-slate-700">
                Tổng cột: <strong>{fields.length}</strong>
              </span>
              {currentKeyField && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-xs font-bold shadow-sm">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    Cột Key: {currentKeyField.label} ({currentKeyField.key})
                  </span>
                </span>
              )}
            </div>
          </div>

          {/* Columns List */}
          {loadingFields ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Đang tải cấu trúc cột...
            </div>
          ) : fields.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Chưa có cột nào trong bảng này.
            </div>
          ) : (
            <div className="space-y-3">
              {fields.map((field, index) => {
                const meta = FIELD_TYPE_MAP[field.fieldType] ?? FIELD_TYPE_MAP.TEXT;
                const Icon = meta.icon;
                const optionList = normalizeOptionsToStrings(field.options);
                const isProtected = field.isKey || field.isSystem;
                const isBusy = busyId === field.id;

                return (
                  <div
                    key={field.id}
                    className={cn(
                      "rounded-2xl border-2 p-3.5 md:p-4 transition-all",
                      field.isKey
                        ? "border-orange-400 bg-orange-50/60 dark:bg-orange-950/20"
                        : "border-amber-200/70 dark:border-slate-800 bg-white dark:bg-slate-900"
                    )}
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      {/* Left: Order + Field Info */}
                      <div className="flex items-start gap-3 min-w-0">
                        {/* Up / Down Reorder Buttons */}
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={index === 0 || reordering}
                            onClick={() => void handleMove(index, -1)}
                            className="w-9 h-8 rounded-lg border border-amber-300 dark:border-slate-700 bg-amber-50 dark:bg-slate-800 text-amber-950 dark:text-slate-200 hover:bg-amber-200/70 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            title="Đưa lên trên"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={index === fields.length - 1 || reordering}
                            onClick={() => void handleMove(index, 1)}
                            className="w-9 h-8 rounded-lg border border-amber-300 dark:border-slate-700 bg-amber-50 dark:bg-slate-800 text-amber-950 dark:text-slate-200 hover:bg-amber-200/70 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            title="Đưa xuống dưới"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Type Icon */}
                        <div
                          className={cn(
                            "w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border",
                            field.isKey
                              ? "bg-orange-500 text-white border-orange-600"
                              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                          )}
                        >
                          <Icon className="w-5 h-5" />
                        </div>

                        {/* Labels & Badges */}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-base text-slate-900 dark:text-slate-100">
                              {field.label}
                            </span>

                            {field.isKey && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gradient-to-r from-orange-500 to-amber-400 text-white shadow-sm">
                                🔑 Cột Key
                              </span>
                            )}

                            {field.isSystem ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-900 text-amber-50 dark:bg-amber-800">
                                <Shield className="w-3 h-3" />
                                Hệ thống
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                                Tự thêm
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <code className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-slate-700 dark:text-slate-300">
                              {field.key}
                            </code>
                            <span>•</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {meta.label} ({field.fieldType})
                            </span>
                            {field.defaultValue && (
                              <>
                                <span>•</span>
                                <span>Mặc định: {field.defaultValue}</span>
                              </>
                            )}
                          </div>

                          {optionList.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {optionList.map((opt, optIdx) => (
                                <span
                                  key={`${field.id}-opt-${optIdx}`}
                                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-100/80 dark:bg-slate-800 text-amber-900 dark:text-slate-300 border border-amber-200 dark:border-slate-700"
                                >
                                  {opt}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Quick Toggles & CRUD Actions */}
                      <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                        {/* Quick Toggles */}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleProp(field, "showInTable")
                          }
                          className={cn(
                            "px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer min-h-[38px]",
                            field.showInTable
                              ? "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700 hover:bg-slate-200"
                          )}
                        >
                          {field.showInTable ? "✓ Hiện bảng" : "Ẩn bảng"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleProp(field, "showOnScan")
                          }
                          className={cn(
                            "px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer min-h-[38px]",
                            field.showOnScan
                              ? "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700 hover:bg-slate-200"
                          )}
                        >
                          {field.showOnScan ? "✓ Hiện khi quét" : "Ẩn khi quét"}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleToggleProp(field, "isRequired")
                          }
                          className={cn(
                            "px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer min-h-[38px]",
                            field.isRequired
                              ? "bg-orange-500 text-white border-orange-600 hover:bg-orange-600"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700 hover:bg-slate-200"
                          )}
                        >
                          {field.isRequired ? "★ Bắt buộc" : "Tùy chọn"}
                        </button>

                        {/* Switch Key Button */}
                        {!field.isKey && (
                          <button
                            type="button"
                            onClick={() => setKeyCandidate(field)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-900 hover:bg-amber-950 text-amber-50 shadow-sm transition-colors cursor-pointer min-h-[38px]"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                            <span>Đặt làm cột Key</span>
                          </button>
                        )}

                        {/* Edit Button */}
                        <button
                          type="button"
                          onClick={() => openEditModal(field)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-amber-300 dark:border-slate-700 bg-amber-50 dark:bg-slate-800 text-amber-950 dark:text-slate-100 hover:bg-amber-100 transition-colors cursor-pointer min-h-[38px]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>

                        {/* Delete Button (locked for Key or System fields) */}
                        {isProtected ? (
                          <button
                            type="button"
                            disabled
                            title="Không thể xóa cột Key chính hoặc cột hệ thống (chỉ có thể ẩn đi)"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed min-h-[38px]"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Khóa xóa</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteField(field)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 transition-colors cursor-pointer min-h-[38px]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* TAB 6: AUDIT LOG & UNDO */
        <div className="fuji-card bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-amber-200/80 dark:border-slate-800 shadow-sm p-4 md:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-amber-200/60 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <History className="w-5 h-5 text-amber-800 dark:text-amber-300" />
              <div>
                <h2 className="text-lg font-bold text-amber-950 dark:text-slate-100">
                  Nhật ký thao tác & Hoàn tác (Audit Log)
                </h2>
                <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400">
                  Hiển thị 50 thao tác gần nhất. Hỗ trợ hoàn tác 1 chạm cho Bán
                  hết lô, Thu hàng cận date và Cập nhật hàng chờ.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "UNDOABLE", label: "Có thể hoàn tác" },
                  { id: "UNDONE", label: "Đã hoàn tác" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLogFilter(f.id)}
                  className={cn(
                    "px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer",
                    logFilter === f.id
                      ? "bg-amber-900 text-white border-amber-950"
                      : "bg-amber-50/70 dark:bg-slate-800 text-amber-950 dark:text-slate-300 border-amber-200 dark:border-slate-700 hover:bg-amber-100"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loadingLogs ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Đang tải nhật ký thao tác...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Chưa có bản ghi nhật ký nào phù hợp.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLogs.map((log) => {
                const actionMeta = ACTION_LABELS[log.action] ?? {
                  label: log.action,
                  color: "bg-slate-100 text-slate-800 border-slate-300",
                };
                const canUndo = !log.undone && UNDOABLE_ACTIONS.has(log.action);

                return (
                  <div
                    key={log.id}
                    className={cn(
                      "rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3",
                      log.undone
                        ? "bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-75"
                        : "bg-white dark:bg-slate-900 border-amber-200/80 dark:border-slate-800"
                    )}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-xs font-bold border",
                            actionMeta.color
                          )}
                        >
                          {actionMeta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                          {log.entityType}
                          {log.entityId ? ` #${log.entityId.slice(-6)}` : ""}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>

                      <div className="font-semibold text-sm md:text-base text-slate-900 dark:text-slate-100">
                        {log.summary}
                      </div>

                      {(log.beforeData != null || log.afterData != null) && (
                        <details className="text-xs text-slate-500">
                          <summary className="cursor-pointer hover:text-amber-800 font-medium">
                            Xem dữ liệu trước / sau
                          </summary>
                          <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2">
                            {log.beforeData != null && (
                              <pre className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto text-[11px] font-mono">
                                Trước:{" "}
                                {JSON.stringify(log.beforeData, null, 2)}
                              </pre>
                            )}
                            {log.afterData != null && (
                              <pre className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto text-[11px] font-mono">
                                Sau: {JSON.stringify(log.afterData, null, 2)}
                              </pre>
                            )}
                          </div>
                        </details>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {log.undone ? (
                        <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đã hoàn tác</span>
                        </span>
                      ) : canUndo ? (
                        <button
                          type="button"
                          disabled={undoingId === log.id}
                          onClick={() => void handleUndoLog(log)}
                          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs md:text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <RotateCcw
                            className={cn(
                              "w-4 h-4",
                              undoingId === log.id && "animate-spin"
                            )}
                          />
                          <span>
                            {undoingId === log.id
                              ? "Đang hoàn tác..."
                              : "Hoàn tác"}
                          </span>
                        </button>
                      ) : (
                        <span className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-semibold">
                          Chỉ ghi nhận
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT COLUMN (ORCA SCAN 15 FIELD TYPES) */}
      {modalOpen && activeTab !== "AUDIT_LOG" && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-6">
          <div className="fuji-card bg-white dark:bg-slate-900 rounded-2xl border border-amber-300/80 dark:border-slate-700 w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-amber-200/70 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-amber-950 dark:text-slate-100">
                  {editingField
                    ? `Chỉnh sửa cột: ${editingField.label}`
                    : `Thêm cột mới vào ${currentTabMeta.label}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingField?.isSystem
                    ? "Cột hệ thống: có thể đổi tên hiển thị, tùy chọn & phạm vi hiển thị (khóa đổi kiểu biến để bảo vệ dữ liệu)."
                    : "Chọn tên cột, kiểu biến trực quan và cấu hình hiển thị."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveModal(e)}
              className="p-5 overflow-y-auto space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-amber-950 dark:text-slate-300 mb-1.5">
                    Tên cột hiển thị *
                  </label>
                  <input
                    required
                    value={formLabel}
                    onChange={(e) => setFormLabel(e.target.value)}
                    placeholder="VD: Số tủ, Nhiệt độ bảo quản, Người phụ trách..."
                    className="w-full rounded-xl border-2 border-amber-200 dark:border-slate-700 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-amber-950 dark:text-slate-300 mb-1.5">
                    Mã Key (tự sinh nếu bỏ trống)
                  </label>
                  <input
                    value={
                      editingField
                        ? editingField.key
                        : formKey || toSlugPreview(formLabel)
                    }
                    disabled={Boolean(editingField)}
                    onChange={(e) => setFormKey(e.target.value)}
                    placeholder="tu_dong_sinh_tu_ten"
                    className="w-full rounded-xl border-2 border-amber-200 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono bg-slate-50 dark:bg-slate-800 disabled:opacity-70 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* 15 Field Types Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-amber-950 dark:text-slate-300">
                    Kiểu biến dữ liệu (15 loại kiểu Orca Scan)
                  </label>
                  {editingField?.isSystem && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <Lock className="w-3.5 h-3.5" />
                      Đã khóa đổi kiểu (cột hệ thống)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {FIELD_TYPES.map((ft) => {
                    const Icon = ft.icon;
                    const selected = formType === ft.value;
                    const disabled = Boolean(editingField?.isSystem);

                    return (
                      <button
                        key={ft.value}
                        type="button"
                        disabled={disabled}
                        onClick={() => setFormType(ft.value)}
                        className={cn(
                          "text-left p-3 rounded-xl border-2 transition-all flex items-start gap-2.5",
                          selected
                            ? "border-orange-500 bg-orange-50 dark:bg-orange-950/40 shadow-sm"
                            : "border-slate-200 dark:border-slate-700 hover:border-amber-300 bg-white dark:bg-slate-900",
                          disabled && !selected && "opacity-45 cursor-not-allowed",
                          !disabled && "cursor-pointer"
                        )}
                      >
                        <div
                          className={cn(
                            "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                            selected
                              ? "bg-orange-500 text-white"
                              : "bg-emerald-50 dark:bg-slate-800 text-emerald-700 dark:text-emerald-400"
                          )}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                            {ft.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                            {ft.desc}
                          </div>
                          <div className="text-[10px] text-amber-800 dark:text-amber-300 font-medium mt-1">
                            {ft.example}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Options for SELECT / MULTI_SELECT */}
              {(formType === "SELECT" || formType === "MULTI_SELECT") && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-amber-950 dark:text-slate-300 mb-1.5">
                    Danh sách lựa chọn (mỗi dòng hoặc ngăn cách bởi dấu phẩy)
                  </label>
                  <textarea
                    rows={3}
                    value={formOptionsText}
                    onChange={(e) => setFormOptionsText(e.target.value)}
                    placeholder={"VD:\nTủ mát 1\nTủ mát 2\nKho đông sâu"}
                    className="w-full rounded-xl border-2 border-amber-200 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>
              )}

              {/* Default Value & Checkboxes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-amber-950 dark:text-slate-300 mb-1.5">
                    Giá trị mặc định (tùy chọn)
                  </label>
                  <input
                    value={formDefaultValue}
                    onChange={(e) => setFormDefaultValue(e.target.value)}
                    placeholder="Để trống nếu không có mặc định"
                    className="w-full rounded-xl border-2 border-amber-200 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div className="flex flex-wrap gap-3 py-1">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formRequired}
                      onChange={(e) => setFormRequired(e.target.checked)}
                    />
                    <span>Bắt buộc</span>
                  </label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowInTable}
                      onChange={(e) => setFormShowInTable(e.target.checked)}
                    />
                    <span>Hiện ở Bảng</span>
                  </label>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShowOnScan}
                      onChange={(e) => setFormShowOnScan(e.target.checked)}
                    />
                    <span>Hiện khi Quét</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-amber-200/70 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {savingForm
                    ? "Đang lưu..."
                    : editingField
                      ? "Lưu thay đổi"
                      : "Tạo cột mới"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: SWITCH PRIMARY KEY */}
      {keyCandidate && activeTab !== "AUDIT_LOG" && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fuji-card bg-white dark:bg-slate-900 rounded-2xl border-2 border-orange-400 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Xác nhận đổi cột Key chính?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  Bạn sắp đặt{" "}
                  <strong className="text-orange-600">
                    {keyCandidate.label} ({keyCandidate.key})
                  </strong>{" "}
                  làm cột Key chính cho bảng{" "}
                  <strong>{activeTab}</strong>. Cột Key cũ{" "}
                  {currentKeyField
                    ? `(${currentKeyField.label})`
                    : ""}{" "}
                  sẽ chuyển về cột thường, đồng thời cột mới sẽ tự động bật{" "}
                  <strong>Bắt buộc</strong> và <strong>Hiện ở bảng</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={switchingKey}
                onClick={() => setKeyCandidate(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={switchingKey}
                onClick={() => void handleConfirmSwitchKey()}
                className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60"
              >
                {switchingKey ? "Đang chuyển..." : "Xác nhận đổi cột Key"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
