"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Camera,
  Check,
  Highlighter,
  Italic,
  List,
  Minus,
  Plus,
  Trash2,
  Underline,
} from "lucide-react";
import { calcExpFromMfg } from "@/lib/field-types";
import { compressToWebp } from "@/lib/image-webp";
import { cn } from "@/lib/utils";
import type { FloorMapBlockDto } from "@/components/scan/types";
import { sanitizeRichHtml } from "./DynamicFieldDisplay";

export interface NumberStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  size?: "normal" | "large";
  allowDecimal?: boolean;
  placeholder?: string;
}

export function NumberStepper({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  size = "normal",
  allowDecimal = false,
  placeholder,
}: NumberStepperProps) {
  const safeVal = Number.isFinite(value) ? value : 0;

  const clamp = (n: number) => {
    let res = allowDecimal ? n : Math.round(n);
    if (min !== undefined) res = Math.max(min, res);
    if (max !== undefined) res = Math.min(max, res);
    return res;
  };

  const btnCls =
    size === "large"
      ? "min-w-14 h-14 text-lg"
      : "min-w-12 h-12 text-base";

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(clamp(safeVal - step))}
        disabled={min !== undefined && safeVal <= min}
        className={cn(
          btnCls,
          "shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 active:scale-95 disabled:opacity-40 font-bold text-slate-800 transition"
        )}
        aria-label="Giảm"
      >
        <Minus className="w-5 h-5" />
      </button>

      <input
        type="number"
        inputMode={allowDecimal ? "decimal" : "numeric"}
        min={min}
        max={max}
        step={allowDecimal ? "any" : step}
        placeholder={placeholder}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange(min ?? 0);
            return;
          }
          const parsed = Number(raw);
          if (!Number.isNaN(parsed)) {
            onChange(clamp(parsed));
          }
        }}
        className={cn(
          "flex-1 min-w-0 text-center font-bold rounded-xl border border-slate-300 bg-white px-3 focus:outline-none focus:ring-2 focus:ring-orange-500",
          size === "large" ? "h-14 text-lg" : "h-12 text-base"
        )}
      />

      <button
        type="button"
        onClick={() => onChange(clamp(safeVal + step))}
        disabled={max !== undefined && safeVal >= max}
        className={cn(
          btnCls,
          "shrink-0 inline-flex items-center justify-center rounded-xl border border-orange-300 bg-orange-50 hover:bg-orange-100 active:scale-95 disabled:opacity-40 font-bold text-orange-700 transition"
        )}
        aria-label="Tăng"
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
}

function parseChoiceOptions(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((o) => String(o).trim()).filter(Boolean);
  }
  if (typeof raw === "object" && raw !== null && "choices" in raw) {
    const choices = (raw as { choices?: unknown }).choices;
    if (Array.isArray(choices)) {
      return choices.map((o) => String(o).trim()).filter(Boolean);
    }
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((o) => String(o).trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((v) => String(v)).filter(Boolean);
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v)).filter(Boolean);
    } catch {
      return val
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  size?: "normal" | "large";
}

function RichTextEditor({ value, onChange, size = "normal" }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>("");

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeRichHtml(value || "");
    if (sanitized !== lastEmittedRef.current && el.innerHTML !== sanitized) {
      el.innerHTML = sanitized;
      lastEmittedRef.current = sanitized;
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeRichHtml(el.innerHTML);
    lastEmittedRef.current = clean;
    onChange(clean);
  };

  const applyCommand = (command: string, commandVal?: string) => {
    editorRef.current?.focus();
    try {
      if (command === "hiliteColor") {
        const ok = document.execCommand("hiliteColor", false, commandVal);
        if (!ok) {
          document.execCommand("backColor", false, commandVal);
        }
      } else {
        document.execCommand(command, false, commandVal);
      }
    } catch {
      // Ignore unsupported execCommand on exotic browsers
    }
    emitChange();
  };

  const btnCls =
    "inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 active:scale-95 transition";

  return (
    <div className="rounded-xl border border-slate-300 overflow-hidden bg-white">
      <div className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-50 border-b border-slate-200">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("bold");
          }}
          className={btnCls}
          title="In đậm"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("italic");
          }}
          className={btnCls}
          title="In nghiêng"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("underline");
          }}
          className={btnCls}
          title="Gạch chân"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("insertUnorderedList");
          }}
          className={btnCls}
          title="Danh sách chấm"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCommand("hiliteColor", "#fef08a");
          }}
          className={cn(btnCls, "bg-yellow-100 border-yellow-300 text-amber-900 hover:bg-yellow-200")}
          title="Highlight vàng"
        >
          <Highlighter className="w-4 h-4" />
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onBlur={emitChange}
        className={cn(
          "px-3 py-2.5 text-slate-900 focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5",
          size === "large" ? "min-h-[120px] text-base" : "min-h-[96px] text-sm"
        )}
      />
    </div>
  );
}

export interface DynamicFieldInputProps {
  field: {
    key?: string;
    fieldType: string;
    label: string;
    options?: unknown;
    config?: unknown;
    isRequired?: boolean;
  };
  value: unknown;
  onChange: (value: unknown) => void;
  mapBlocks?: FloorMapBlockDto[];
  size?: "normal" | "large";
}

export function DynamicFieldInput({
  field,
  value,
  onChange,
  mapBlocks = [],
  size = "normal",
}: DynamicFieldInputProps) {
  const [compressing, setCompressing] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const inputCls = cn(
    "w-full rounded-xl border border-slate-300 bg-white px-3 focus:outline-none focus:ring-2 focus:ring-orange-500",
    size === "large" ? "py-3.5 text-base" : "py-2.5 text-sm"
  );

  const chipCls = size === "large" ? "px-3.5 py-2.5 text-sm" : "px-3 py-2 text-xs";

  switch (field.fieldType) {
    case "NUMBER": {
      const numVal =
        typeof value === "number"
          ? value
          : value === "" || value === null || value === undefined
          ? 0
          : Number(value) || 0;
      return (
        <NumberStepper
          value={numVal}
          onChange={(next) => onChange(next)}
          min={0}
          size={size}
          allowDecimal
        />
      );
    }

    case "RICH_TEXT":
      return (
        <RichTextEditor
          value={typeof value === "string" ? value : ""}
          onChange={(html) => onChange(html)}
          size={size}
        />
      );

    case "LONG_TEXT":
      return (
        <textarea
          rows={3}
          required={field.isRequired}
          value={typeof value === "string" ? value : value ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Nhập ${field.label.toLowerCase()}...`}
          className={inputCls}
        />
      );

    case "SELECT": {
      const choices = parseChoiceOptions(field.options);
      const selected = typeof value === "string" ? value : "";
      if (choices.length === 0) {
        return (
          <input
            type="text"
            value={selected}
            onChange={(e) => onChange(e.target.value)}
            placeholder={`Nhập ${field.label.toLowerCase()}...`}
            className={inputCls}
          />
        );
      }
      return (
        <div className="flex flex-wrap gap-2">
          {choices.map((opt) => {
            const active = selected === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onChange(active && !field.isRequired ? "" : opt)}
                className={cn(
                  chipCls,
                  "rounded-xl border font-semibold transition-all active:scale-95",
                  active
                    ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
                )}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    case "MULTI_SELECT": {
      const choices = parseChoiceOptions(field.options);
      const selectedList = toStringArray(value);
      if (choices.length === 0) {
        return (
          <input
            type="text"
            value={selectedList.join(", ")}
            onChange={(e) =>
              onChange(
                e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
              )
            }
            placeholder="Nhập các mục, cách nhau bởi dấu phẩy..."
            className={inputCls}
          />
        );
      }
      return (
        <div className="flex flex-wrap gap-2">
          {choices.map((opt) => {
            const active = selectedList.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  const next = active
                    ? selectedList.filter((item) => item !== opt)
                    : [...selectedList, opt];
                  onChange(next);
                }}
                className={cn(
                  chipCls,
                  "inline-flex items-center gap-1.5 rounded-xl border font-semibold transition-all active:scale-95",
                  active
                    ? "bg-orange-600 border-orange-600 text-white shadow-xs"
                    : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
                )}
              >
                {active && <Check className="w-3.5 h-3.5" />}
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      );
    }

    case "BOOLEAN": {
      const isTrue =
        value === true || value === "true" || value === 1 || value === "1";
      const isFalse =
        value === false || value === "false" || value === 0 || value === "0";

      return (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange(true)}
            className={cn(
              "rounded-xl border font-bold transition-all active:scale-95",
              size === "large" ? "py-3.5 text-base" : "py-2.5 text-sm",
              isTrue
                ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
            )}
          >
            Có
          </button>
          <button
            type="button"
            onClick={() => onChange(false)}
            className={cn(
              "rounded-xl border font-bold transition-all active:scale-95",
              size === "large" ? "py-3.5 text-base" : "py-2.5 text-sm",
              isFalse
                ? "bg-slate-800 border-slate-800 text-white shadow-xs"
                : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
            )}
          >
            Không
          </button>
        </div>
      );
    }

    case "IMAGE": {
      const imgSrc = typeof value === "string" && value.startsWith("data:") ? value : "";
      const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImgError(null);
        setCompressing(true);
        try {
          const webp = await compressToWebp(file, 600, 0.75);
          onChange(webp);
        } catch (err) {
          setImgError(err instanceof Error ? err.message : "Không thể nén ảnh");
        } finally {
          setCompressing(false);
          e.target.value = "";
        }
      };

      return (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={compressing}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl border border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 font-semibold transition active:scale-95 disabled:opacity-50",
                size === "large" ? "px-4 py-3 text-base" : "px-3.5 py-2.5 text-sm"
              )}
            >
              <Camera className="w-4 h-4" />
              <span>{compressing ? "Đang nén WebP..." : "Chụp / Chọn ảnh"}</span>
            </button>

            {imgSrc && (
              <button
                type="button"
                onClick={() => onChange("")}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xoá ảnh</span>
              </button>
            )}
          </div>

          {imgError && (
            <div className="text-xs text-red-600">{imgError}</div>
          )}

          {imgSrc && (
            <div className="inline-block rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgSrc}
                alt={field.label}
                className="w-28 h-28 object-cover"
              />
            </div>
          )}
        </div>
      );
    }

    case "MAP_ZONES": {
      const selectedZones = toStringArray(value);
      if (mapBlocks.length === 0) {
        return (
          <div className="text-xs text-slate-500 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            Chưa có ô nào trên Sơ đồ 2D. Hãy tạo tủ/kệ trong mục Sơ đồ 2D.
          </div>
        );
      }

      return (
        <div className="flex flex-wrap gap-2">
          {mapBlocks.map((block) => {
            const active = selectedZones.includes(block.id);
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => {
                  const next = active
                    ? selectedZones.filter((id) => id !== block.id)
                    : [...selectedZones, block.id];
                  onChange(next);
                }}
                className={cn(
                  chipCls,
                  "inline-flex items-center gap-2 rounded-xl border font-semibold transition-all active:scale-95",
                  active
                    ? "text-white shadow-sm ring-2 ring-offset-1 ring-orange-400"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                )}
                style={
                  active
                    ? { backgroundColor: block.color, borderColor: block.color }
                    : undefined
                }
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0 border border-white/60"
                  style={{ backgroundColor: block.color }}
                />
                <span>{block.label}</span>
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </div>
      );
    }

    case "MFG_DURATION": {
      const obj =
        typeof value === "object" && value !== null
          ? (value as {
              mfgDate?: string;
              amount?: number;
              unit?: "days" | "months" | "years";
              expDate?: string;
            })
          : { mfgDate: "", amount: 1, unit: "months" as const, expDate: "" };

      const mfgDate = obj.mfgDate ?? "";
      const amount = Number.isFinite(obj.amount) ? Number(obj.amount) : 1;
      const unit: "days" | "months" | "years" =
        obj.unit === "days" || obj.unit === "years" ? obj.unit : "months";

      const updateMfgDuration = (
        nextMfg: string,
        nextAmount: number,
        nextUnit: "days" | "months" | "years"
      ) => {
        const expDate = calcExpFromMfg(nextMfg, nextAmount, nextUnit);
        onChange({
          mfgDate: nextMfg,
          amount: nextAmount,
          unit: nextUnit,
          expDate,
        });
      };

      return (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600">NSX</span>
              <input
                type="date"
                value={mfgDate}
                onChange={(e) =>
                  updateMfgDuration(e.target.value, amount, unit)
                }
                className={inputCls}
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-600">Thời hạn</span>
              <NumberStepper
                value={amount}
                min={0}
                size={size}
                onChange={(n) => updateMfgDuration(mfgDate, n, unit)}
              />
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600">Đơn vị</span>
              <select
                value={unit}
                onChange={(e) =>
                  updateMfgDuration(
                    mfgDate,
                    amount,
                    e.target.value as "days" | "months" | "years"
                  )
                }
                className={inputCls}
              >
                <option value="days">Ngày</option>
                <option value="months">Tháng</option>
                <option value="years">Năm</option>
              </select>
            </label>
          </div>
          {obj.expDate && (
            <div className="text-xs font-semibold text-orange-700">
              HSD tự tính: {obj.expDate}
            </div>
          )}
        </div>
      );
    }

    case "DATE":
      return (
        <input
          type="date"
          required={field.isRequired}
          value={typeof value === "string" ? value.slice(0, 10) : ""}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        />
      );

    case "DATETIME":
      return (
        <input
          type="datetime-local"
          required={field.isRequired}
          value={typeof value === "string" ? value.slice(0, 16) : ""}
          onChange={(e) => onChange(e.target.value)}
          className={inputCls}
        />
      );

    case "CURRENCY":
      return (
        <div className="relative flex items-center">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            required={field.isRequired}
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) =>
              onChange(e.target.value === "" ? "" : Number(e.target.value))
            }
            placeholder="0"
            className={cn(inputCls, "pr-14 font-semibold")}
          />
          <span className="absolute right-3 text-xs font-bold text-slate-500">
            VNĐ
          </span>
        </div>
      );

    case "PHONE":
      return (
        <input
          type="tel"
          inputMode="tel"
          required={field.isRequired}
          value={typeof value === "string" ? value : value ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="VD: 0901234567"
          className={inputCls}
        />
      );

    case "BARCODE":
      return (
        <input
          type="text"
          required={field.isRequired}
          value={typeof value === "string" ? value : value ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập hoặc quét mã vạch..."
          className={cn(inputCls, "font-mono")}
        />
      );

    default:
      return (
        <input
          type="text"
          required={field.isRequired}
          value={typeof value === "string" ? value : value ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`Nhập ${field.label.toLowerCase()}...`}
          className={inputCls}
        />
      );
  }
}
