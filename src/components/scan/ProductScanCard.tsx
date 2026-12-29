"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  ArchiveRestore,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitMerge,
  MapPin,
  Plus,
  PlusSquare,
  X,
  ZoomIn,
} from "lucide-react";
import { DynamicFieldDisplay } from "@/components/fields/DynamicFieldDisplay";
import { NumberStepper } from "@/components/fields/DynamicFieldInput";
import { calcExpFromMfg } from "@/lib/field-types";
import { compressToWebp } from "@/lib/image-webp";
import { enqueueOfflineAction } from "@/lib/offline-store";
import {
  calcAlertDateInfo,
  calcPullDateInfo,
  cn,
  daysUntilExpiry,
  formatDate,
  formatDateTime,
  getExpiryBadge,
  resolvePullDaysBefore,
} from "@/lib/utils";
import type {
  BatchDto,
  CustomFieldDto,
  FloorMapDto,
  HandlingRuleDto,
  ProductScanDto,
} from "./types";

interface ProductScanCardProps {
  product: ProductScanDto;
  customFields: CustomFieldDto[];
  handlingRules: HandlingRuleDto[];
  floorMap?: FloorMapDto | null;
  coldRoomMode: boolean;
  isOffline?: boolean;
  onRefresh: () => Promise<void>;
  onQueueChanged?: () => Promise<void>;
}

function getNormalizedZoneIds(product: ProductScanDto): string[] {
  const list = Array.isArray(product.mapZoneIds)
    ? product.mapZoneIds.map(String).filter(Boolean)
    : [];
  if (product.mapZoneId && !list.includes(product.mapZoneId)) {
    list.unshift(product.mapZoneId);
  }
  return list;
}

export function ProductScanCard({
  product,
  customFields,
  handlingRules,
  floorMap,
  coldRoomMode,
  isOffline = false,
  onRefresh,
  onQueueChanged,
}: ProductScanCardProps) {
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [pullTarget, setPullTarget] = useState<BatchDto | null>(null);
  const [pullQty, setPullQty] = useState(1);
  const [pullNote, setPullNote] = useState("");

  // Add batch + MFG auto-calc states
  const [mfgDate, setMfgDate] = useState("");
  const [durationAmount, setDurationAmount] = useState(6);
  const [durationUnit, setDurationUnit] = useState<"days" | "months" | "years">("months");
  const [expDate, setExpDate] = useState("");
  const [qty, setQty] = useState(1);
  const [ruleId, setRuleId] = useState(product.defaultHandlingRuleId ?? "");
  const [showBatchExtra, setShowBatchExtra] = useState(false);
  const [mergePromptBatch, setMergePromptBatch] = useState<BatchDto | null>(null);

  // Image + 2D Map modals
  const [imageSrc, setImageSrc] = useState<string | null>(product.imageData ?? null);
  const [zoomedImage, setZoomedImage] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const syncExpFromMfg = (
    nextMfg: string,
    nextAmount: number,
    nextUnit: "days" | "months" | "years"
  ) => {
    const computed = calcExpFromMfg(nextMfg, nextAmount, nextUnit);
    if (computed) {
      setExpDate(computed);
    }
  };

  const submitBatch = async (mergeWithExisting: boolean, mergeBatchId?: string) => {
    setBusyId("add");
    const payload = {
      productId: product.id,
      mfgDate: mfgDate || null,
      expDate,
      quantity: qty,
      handlingRuleId: ruleId || null,
      mergeWithExisting,
      mergeBatchId: mergeBatchId ?? null,
    };

    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setShowAddBatch(false);
        setMergePromptBatch(null);
        setMfgDate("");
        setExpDate("");
        setQty(1);
        await onRefresh();
        showToast(
          mergeWithExisting
            ? "Đã cộng dồn số lượng vào lô hiện có"
            : "Đã nhập thêm lô mới"
        );
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Không thể lưu lô hàng");
      }
    } catch {
      await enqueueOfflineAction({
        url: "/api/batches",
        method: "POST",
        body: payload,
        label: `Nhập lô ${product.barcode} (SL: ${qty})`,
      });
      await onQueueChanged?.();
      setShowAddBatch(false);
      setMergePromptBatch(null);
      showToast("Mất mạng: đã lưu thao tác vào hàng đợi Offline");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDate) return;

    const targetYmd = expDate.slice(0, 10);
    const matching = product.batches.find(
      (b) => b.status === "ACTIVE" && b.expDate.slice(0, 10) === targetYmd
    );

    if (matching) {
      setMergePromptBatch(matching);
      return;
    }

    await submitBatch(false);
  };

  const handleSoldOut = async (batch: BatchDto) => {
    setBusyId(batch.id);
    const url = `/api/batches/${batch.id}/sold-out`;
    try {
      const res = await fetch(url, { method: "PATCH" });
      if (res.ok) {
        await onRefresh();
        showToast("Đã báo bán hết lô");
      }
    } catch {
      await enqueueOfflineAction({
        url,
        method: "PATCH",
        label: `Báo bán hết ${product.barcode}`,
      });
      await onQueueChanged?.();
      showToast("Mất mạng: đã xếp hàng đợi Báo bán hết");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPull = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pullTarget) return;
    setBusyId(pullTarget.id);
    const url = `/api/batches/${pullTarget.id}/pull`;
    const payload = { quantity: pullQty, note: pullNote || null };

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setPullTarget(null);
        setPullNote("");
        await onRefresh();
        showToast("Đã chuyển sang Hàng chờ xử lý");
      }
    } catch {
      await enqueueOfflineAction({
        url,
        method: "POST",
        body: payload,
        label: `Thu hàng ${product.barcode} (SL: ${pullQty})`,
      });
      await onQueueChanged?.();
      setPullTarget(null);
      showToast("Mất mạng: đã xếp hàng đợi Thu hàng");
    } finally {
      setBusyId(null);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpdatingPhoto(true);
    try {
      const webp = await compressToWebp(file, 600, 0.75);
      setImageSrc(webp);
      const url = `/api/products/${product.id}`;
      try {
        const res = await fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageData: webp }),
        });
        if (res.ok) {
          await onRefresh();
          showToast("Đã cập nhật ảnh sản phẩm WebP");
        } else {
          showToast("Đã nén ảnh nhưng máy chủ chưa lưu được");
        }
      } catch {
        await enqueueOfflineAction({
          url,
          method: "PATCH",
          body: { imageData: webp },
          label: `Cập nhật ảnh ${product.barcode}`,
        });
        await onQueueChanged?.();
        showToast("Mất mạng: đã lưu ảnh vào hàng đợi Offline");
      }
    } catch {
      showToast("Không thể đọc/nén tệp ảnh");
    } finally {
      setUpdatingPhoto(false);
      e.target.value = "";
    }
  };

  const totalQty = product.batches.reduce((sum, b) => sum + b.quantity, 0);
  const effectiveAlertDays = product.supplier?.alertDaysBefore ?? product.alertDaysBefore;
  const mapBlocks = floorMap?.blocks ?? [];
  const zoneIds = getNormalizedZoneIds(product);
  const displayImage = imageSrc ?? product.imageData ?? null;
  const visibleCustomFields = customFields.filter(
    (cf) => cf.showOnScan && !cf.isSystem
  );
  const stepperSize = coldRoomMode ? "large" : "normal";
  const addBatchPullResolved = resolvePullDaysBefore({
    mfgDate: mfgDate || null,
    expDate: expDate || null,
    productPullDays: product.pullDaysBefore,
    supplierPullDays: product.supplier?.pullDaysBefore,
  });
  const addBatchPullPreview = expDate
    ? calcPullDateInfo(expDate, addBatchPullResolved.days)
    : null;

  return (
    <div className="space-y-4">
      {toast && (
        <div className="p-3 rounded-xl bg-emerald-600 text-white text-sm font-medium text-center shadow-sm">
          {toast}
        </div>
      )}

      {isOffline && (
        <div className="p-3 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold">
          Đang xem dữ liệu Offline từ bộ nhớ máy. Các thao tác sẽ được lưu vào hàng đợi để đồng bộ khi có mạng.
        </div>
      )}

      {/* Product Header & Core Info (Barcode First!) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3.5">
          {/* WebP Product Photo + Quick Camera Capture */}
          <div className="shrink-0 flex flex-col items-center gap-1.5">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              className="hidden"
            />
            {displayImage ? (
              <button
                type="button"
                onClick={() => setZoomedImage(true)}
                className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group"
                title="Bấm để phóng to ảnh"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={displayImage}
                  alt={product.name || product.barcode}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute bottom-1 right-1 p-1 rounded bg-black/65 text-white">
                  <ZoomIn className="w-3 h-3" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={updatingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="w-20 h-20 rounded-xl border-2 border-dashed border-orange-300 bg-orange-50/60 hover:bg-orange-100 text-orange-700 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition"
              >
                <Camera className="w-5 h-5" />
                <span>{updatingPhoto ? "Đang nén" : "Chụp ảnh"}</span>
              </button>
            )}

            {displayImage && (
              <button
                type="button"
                disabled={updatingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 hover:underline"
              >
                <Camera className="w-3 h-3" />
                <span>{updatingPhoto ? "Đang nén..." : "Đổi ảnh"}</span>
              </button>
            )}
          </div>

          {/* Barcode Primary Title + Optional Product Name */}
          <div className="flex-1 min-w-0">
            <div className="font-mono text-2xl sm:text-3xl font-black tracking-tight text-slate-900 break-all">
              {product.barcode}
            </div>
            <div className="text-base font-semibold text-slate-600 mt-0.5">
              {product.name?.trim() ? product.name : "Chưa đặt tên"}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
              <span>
                Mã nội bộ:{" "}
                <strong className="text-slate-700">{product.internalCode || "—"}</strong>
              </span>
              <span>
                Thu trước HSD:{" "}
                <strong className="text-orange-700">
                  {product.pullDaysBefore ?? product.supplier?.pullDaysBefore ?? 1} ngày
                </strong>
              </span>
              <span>
                Báo date trước thu:{" "}
                <strong className="text-slate-700">{effectiveAlertDays} ngày</strong>
              </span>
              <span>
                Tổng tồn: <strong className="text-orange-700">{totalQty}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Map Zones + Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            {zoneIds.length > 0 ? (
              zoneIds.map((id) => {
                const blk = mapBlocks.find((b) => b.id === id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-white shadow-xs"
                    style={{ backgroundColor: blk?.color || "#ea580c" }}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{blk?.label || id}</span>
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-slate-400">Chưa gắn vị trí kệ/tủ</span>
            )}

            {floorMap && (
              <button
                type="button"
                onClick={() => setShowMapModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-bold transition"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Xem trên Sơ đồ 2D</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAddBatch((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold px-4 transition-colors shadow-xs",
              coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
            )}
          >
            <Plus className="w-5 h-5" />
            <span>Nhập thêm lô</span>
          </button>
        </div>

        {/* Metadata + Dynamic Custom Fields */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-100 text-xs">
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Phương án xử lý</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {product.defaultHandlingRule?.name || "Chưa gán"}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Nhà cung cấp</div>
            <div className="font-semibold text-slate-800 mt-0.5">
              {product.supplier?.name || product.supplierName || "—"}
            </div>
            {product.supplier && (
              <div className="mt-1">
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[11px] font-semibold",
                    product.supplier.supportsReturn
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  )}
                >
                  {product.supplier.supportsReturn ? "Có hỗ trợ hàng" : "Không hỗ trợ hàng"}
                </span>
              </div>
            )}
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Thời gian nhập</div>
            <div className="font-medium text-slate-700 mt-0.5">
              {formatDateTime(product.createdAt)}
            </div>
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5">
            <div className="text-slate-400">Thời gian sửa</div>
            <div className="font-medium text-slate-700 mt-0.5">
              {formatDateTime(product.updatedAt)}
            </div>
          </div>

          {visibleCustomFields.map((cf) => (
            <div
              key={cf.id}
              className={cn(
                "bg-orange-50/50 rounded-xl p-2.5 border border-orange-100",
                cf.fieldType === "RICH_TEXT" || cf.fieldType === "LONG_TEXT"
                  ? "col-span-2 sm:col-span-4"
                  : ""
              )}
            >
              <div className="text-orange-800/80 font-medium mb-1">{cf.label}</div>
              <DynamicFieldDisplay
                field={cf}
                value={product.customData?.[cf.key]}
                mapBlocks={mapBlocks}
                compact
              />
            </div>
          ))}
        </div>

        {/* Inline Add Batch Form — HSD + Số lượng lên đầu cho thao tác siêu nhanh */}
        {showAddBatch && (
          <form
            onSubmit={handleAddBatchSubmit}
            className="p-4 rounded-xl bg-orange-50/70 border border-orange-200 space-y-3"
          >
            <div className="font-bold text-sm text-orange-950">Nhập thêm lô mới</div>

            {/* HSD + Số lượng lên trước */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-extrabold uppercase text-orange-900">
                  HSD *
                </span>
                <input
                  required
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className={cn(
                    "w-full rounded-xl border-2 border-orange-300 bg-white px-3 text-base font-bold text-slate-900",
                    coldRoomMode ? "py-3.5" : "py-2.5"
                  )}
                />
              </label>

              <div className="space-y-1">
                <span className="text-xs font-extrabold uppercase text-slate-800 block">
                  Số lượng *
                </span>
                <NumberStepper
                  value={qty}
                  min={1}
                  size={stepperSize}
                  onChange={setQty}
                />
              </div>
            </div>

            {addBatchPullPreview && (
              <div
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold",
                  addBatchPullPreview.mustPullNow
                    ? "bg-red-50 border-red-300 text-red-700"
                    : "bg-white border-orange-300 text-orange-800"
                )}
              >
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span>
                  Ngày thu khỏi quầy: {addBatchPullPreview.pullDateFormatted} (-
                  {addBatchPullResolved.days} ngày)
                </span>
              </div>
            )}

            {/* NSX + tự tính HSD & Phương án xử lý thu gọn bên dưới */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowBatchExtra((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-900 hover:underline"
              >
                <span>
                  {showBatchExtra
                    ? "Ẩn NSX & Phương án xử lý"
                    : "Mở rộng: Tính từ NSX & chọn Phương án xử lý"}
                </span>
                {showBatchExtra ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showBatchExtra && (
                <div className="mt-2.5 space-y-3 p-3 rounded-xl bg-white/80 border border-orange-200/80">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">NSX</span>
                      <input
                        type="date"
                        value={mfgDate}
                        onChange={(e) => {
                          const nextMfg = e.target.value;
                          setMfgDate(nextMfg);
                          syncExpFromMfg(nextMfg, durationAmount, durationUnit);
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                      />
                    </label>

                    <div className="space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        Thời hạn từ NSX
                      </span>
                      <NumberStepper
                        value={durationAmount}
                        min={0}
                        size={stepperSize}
                        onChange={(n) => {
                          setDurationAmount(n);
                          syncExpFromMfg(mfgDate, n, durationUnit);
                        }}
                      />
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">Đơn vị</span>
                      <select
                        value={durationUnit}
                        onChange={(e) => {
                          const nextUnit = e.target.value as "days" | "months" | "years";
                          setDurationUnit(nextUnit);
                          syncExpFromMfg(mfgDate, durationAmount, nextUnit);
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm h-12"
                      >
                        <option value="days">Ngày</option>
                        <option value="months">Tháng</option>
                        <option value="years">Năm</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      Phương án xử lý
                    </span>
                    <select
                      value={ruleId}
                      onChange={(e) => setRuleId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm h-12"
                    >
                      <option value="">Theo mặc định SP</option>
                      {handlingRules.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            {/* Duplicate EXP Prompt */}
            {mergePromptBatch ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-2.5">
                <div className="text-xs font-bold text-amber-950">
                  Sản phẩm đã có lô đang bán trùng HSD ({formatDate(mergePromptBatch.expDate)}, tồn hiện tại: {mergePromptBatch.quantity}). Bạn muốn xử lý thế nào?
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === "add"}
                    onClick={() => void submitBatch(true, mergePromptBatch.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
                  >
                    <GitMerge className="w-4 h-4" />
                    <span>Cộng dồn vào lô hiện có</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === "add"}
                    onClick={() => void submitBatch(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#5c3a21] hover:bg-[#4a2e1a] text-white text-xs font-bold"
                  >
                    <PlusSquare className="w-4 h-4" />
                    <span>Tạo lô riêng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMergePromptBatch(null)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-white"
                  >
                    Quay lại
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddBatch(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-white"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={busyId === "add"}
                  className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  {busyId === "add" ? "Đang lưu..." : "Lưu lô hàng"}
                </button>
              </div>
            )}
          </form>
        )}
      </div>

      {/* FEFO Batch List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">
            Danh sách Lô đang bán ({product.batches.length}) — Sắp xếp FEFO
          </h3>
        </div>

        {product.batches.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Hiện không có lô hàng nào đang tồn. Bấm <strong>Nhập thêm lô</strong> để bổ sung.
          </div>
        ) : (
          product.batches.map((batch, index) => {
            const daysLeft = daysUntilExpiry(batch.expDate);
            const pullResolved = resolvePullDaysBefore({
              mfgDate: batch.mfgDate,
              expDate: batch.expDate,
              productPullDays: product.pullDaysBefore,
              supplierPullDays: product.supplier?.pullDaysBefore,
            });
            const pullDays = pullResolved.days;
            const badge = getExpiryBadge(daysLeft, effectiveAlertDays, pullDays);
            const alertInfo = calcAlertDateInfo(
              batch.expDate,
              effectiveAlertDays,
              pullDays
            );
            const isFefoTop = index === 0;
            const rule = batch.handlingRule ?? product.defaultHandlingRule;

            return (
              <div
                key={batch.id}
                className={cn(
                  "bg-white rounded-2xl border p-4 space-y-3",
                  isFefoTop
                    ? "border-amber-400 ring-2 ring-amber-100"
                    : "border-slate-200"
                )}
              >
                {isFefoTop && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>FEFO — Ưu tiên bán / xử lý trước</span>
                  </div>
                )}

                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="text-lg font-bold text-slate-900">
                      HSD: {formatDate(batch.expDate)}
                    </div>

                    <div
                      className={cn(
                        "inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border",
                        alertInfo.mustPullNow
                          ? "bg-red-50 border-red-300 text-red-700"
                          : "bg-orange-50 border-orange-300 text-orange-800"
                      )}
                    >
                      <span>
                        Ngày thu khỏi quầy: {alertInfo.pullDateFormatted} (-
                        {pullDays} ngày)
                      </span>
                      <span>• {alertInfo.pullStatusText}</span>
                    </div>

                    <div
                      className={cn(
                        "text-xs font-semibold",
                        alertInfo.urgent ? "text-red-600" : "text-sky-700"
                      )}
                    >
                      Ngày bắt đầu xử lý / báo date: {alertInfo.alertDateFormatted}{" "}
                      <span className="text-slate-500 font-normal">
                        (tính từ ngày thu hàng đổ về • {alertInfo.statusText})
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 flex flex-wrap gap-3 pt-0.5">
                      <span>NSX: {formatDate(batch.mfgDate)}</span>
                      <span>
                        SL: <strong className="text-slate-900 text-sm">{batch.quantity}</strong>
                      </span>
                      {rule && (
                        <span>
                          Phương án:{" "}
                          <strong style={{ color: rule.color }}>{rule.name}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={cn("px-3 py-1 rounded-full text-xs font-bold", badge.className)}>
                    {badge.label}
                  </span>
                </div>

                {/* 1-tap Action Buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busyId === batch.id}
                    onClick={() => handleSoldOut(batch)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition-colors",
                      coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm"
                    )}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Báo bán hết</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === batch.id}
                    onClick={() => {
                      setPullTarget(batch);
                      setPullQty(batch.quantity);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold transition-colors",
                      coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm"
                    )}
                  >
                    <ArchiveRestore className="w-4 h-4" />
                    <span>Thu hàng</span>
                  </button>
                </div>

                {/* Inline Pull Confirmation */}
                {pullTarget?.id === batch.id && (
                  <form
                    onSubmit={handleConfirmPull}
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-amber-900">
                      Chuyển sang Hàng chờ xử lý
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <NumberStepper
                        value={pullQty}
                        min={1}
                        max={batch.quantity}
                        size={stepperSize}
                        onChange={setPullQty}
                      />
                      <input
                        type="text"
                        value={pullNote}
                        onChange={(e) => setPullNote(e.target.value)}
                        className="sm:col-span-2 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                        placeholder="Ghi chú (VD: Trả NCC, cận date 3 ngày...)"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPullTarget(null)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600"
                      >
                        Huỷ
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === batch.id}
                        className="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        Xác nhận Thu hàng
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Product Image Zoom Modal */}
      {zoomedImage && displayImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomedImage(false)}
        >
          <button
            type="button"
            onClick={() => setZoomedImage(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Đóng ảnh"
          >
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayImage}
            alt={product.name || product.barcode}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* 2D Floor Map Modal with Blinking Product Zones */}
      {showMapModal && floorMap && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setShowMapModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl p-4 sm:p-5 space-y-3 max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">
                  {floorMap.name} — Vị trí mã {product.barcode}
                </h3>
                <p className="text-xs text-slate-500">
                  Các ô tủ/kệ chứa sản phẩm đang nhấp nháy màu cam
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMapModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              style={{
                aspectRatio: `${floorMap.width || 1000} / ${floorMap.height || 620}`,
              }}
            >
              {mapBlocks.map((blk) => {
                const isTarget = zoneIds.includes(blk.id);
                const leftPct = (blk.x / (floorMap.width || 1000)) * 100;
                const topPct = (blk.y / (floorMap.height || 620)) * 100;
                const wPct = (blk.w / (floorMap.width || 1000)) * 100;
                const hPct = (blk.h / (floorMap.height || 620)) * 100;

                return (
                  <div
                    key={blk.id}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${wPct}%`,
                      height: `${hPct}%`,
                      backgroundColor: blk.color,
                      color: blk.textColor || "#ffffff",
                    }}
                    className={cn(
                      "absolute rounded-lg flex flex-col items-center justify-center p-1 text-center font-bold text-[10px] sm:text-xs shadow-xs transition-all",
                      isTarget
                        ? "animate-pulse ring-4 ring-orange-500 ring-offset-2 z-10 scale-[1.03] shadow-lg"
                        : "opacity-55"
                    )}
                  >
                    {isTarget && (
                      <MapPin className="w-3.5 h-3.5 mb-0.5 text-yellow-200 animate-bounce" />
                    )}
                    <span className="line-clamp-2 leading-tight">{blk.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
