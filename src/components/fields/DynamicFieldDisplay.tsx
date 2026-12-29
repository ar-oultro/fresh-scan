"use client";

import { useState } from "react";
import { X, ZoomIn } from "lucide-react";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import type { FloorMapBlockDto } from "@/components/scan/types";

export function sanitizeRichHtml(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*\/?\s*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"');
}

const BADGE_PALETTE = [
  "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800",
  "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800",
  "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
  "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
  "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800",
];

function getOptionBadgeClass(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return BADGE_PALETTE[Math.abs(hash) % BADGE_PALETTE.length];
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v)).filter(Boolean);
  }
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

export interface DynamicFieldDisplayProps {
  field: {
    fieldType: string;
    label: string;
    options?: unknown;
  };
  value: unknown;
  mapBlocks?: FloorMapBlockDto[];
  compact?: boolean;
}

export function DynamicFieldDisplay({
  field,
  value,
  mapBlocks = [],
  compact = false,
}: DynamicFieldDisplayProps) {
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const isEmpty =
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);

  if (field.fieldType === "BOOLEAN") {
    if (value === null || value === undefined || value === "") {
      return <span className="text-slate-400">—</span>;
    }
    const boolVal =
      value === true || value === "true" || value === "1" || value === 1 || value === "Có";
    return (
      <span
        className={cn(
          "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
          boolVal
            ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800"
            : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
        )}
      >
        {boolVal ? "Có" : "Không"}
      </span>
    );
  }

  if (isEmpty) {
    return <span className="text-slate-400">—</span>;
  }

  switch (field.fieldType) {
    case "RICH_TEXT": {
      const safeHtml = sanitizeRichHtml(String(value));
      return (
        <div
          className="prose prose-sm max-w-none text-slate-800 dark:text-slate-100 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_mark]:bg-yellow-200 [&_mark]:px-0.5"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      );
    }

    case "IMAGE": {
      const src = String(value);
      return (
        <>
          <button
            type="button"
            onClick={() => setZoomedImage(src)}
            className="group relative inline-flex items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            title="Bấm để phóng to ảnh"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={field.label}
              className={cn(
                "object-cover transition-transform group-hover:scale-105",
                compact ? "w-12 h-12" : "w-20 h-20"
              )}
            />
            <span className="absolute bottom-1 right-1 p-1 rounded-md bg-slate-900/70 text-white">
              <ZoomIn className="w-3 h-3" />
            </span>
          </button>

          {zoomedImage && (
            <div
              className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
              onClick={() => setZoomedImage(null)}
            >
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
                aria-label="Đóng ảnh"
              >
                <X className="w-6 h-6" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedImage}
                alt={field.label}
                className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}
        </>
      );
    }

    case "MAP_ZONES": {
      const ids = toStringArray(value);
      if (ids.length === 0) return <span className="text-slate-400">—</span>;
      return (
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id) => {
            const block = mapBlocks.find((b) => b.id === id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold text-white shadow-xs"
                style={{ backgroundColor: block?.color || "#ea580c" }}
              >
                {block?.label || id}
              </span>
            );
          })}
        </div>
      );
    }

    case "SELECT": {
      const text = String(value);
      return (
        <span
          className={cn(
            "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
            getOptionBadgeClass(text)
          )}
        >
          {text}
        </span>
      );
    }

    case "MULTI_SELECT": {
      const items = toStringArray(value);
      if (items.length === 0) return <span className="text-slate-400">—</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {items.map((item) => (
            <span
              key={item}
              className={cn(
                "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                getOptionBadgeClass(item)
              )}
            >
              {item}
            </span>
          ))}
        </div>
      );
    }

    case "CURRENCY": {
      const num = Number(value);
      if (!Number.isFinite(num)) return <span>{String(value)}</span>;
      return (
        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
          {new Intl.NumberFormat("vi-VN").format(num)} đ
        </span>
      );
    }

    case "DATE":
      return <span>{formatDate(String(value))}</span>;

    case "DATETIME":
      return <span>{formatDateTime(String(value))}</span>;

    case "MFG_DURATION": {
      if (typeof value === "object" && value !== null) {
        const obj = value as {
          mfgDate?: string;
          amount?: number;
          unit?: string;
          expDate?: string;
        };
        const unitLabel =
          obj.unit === "years"
            ? "năm"
            : obj.unit === "months"
            ? "tháng"
            : "ngày";
        return (
          <span className="text-xs">
            {obj.mfgDate ? `NSX ${formatDate(obj.mfgDate)}` : ""}
            {obj.amount ? ` (+${obj.amount} ${unitLabel})` : ""}
            {obj.expDate ? ` → HSD ${formatDate(obj.expDate)}` : ""}
          </span>
        );
      }
      return <span>{String(value)}</span>;
    }

    case "PHONE": {
      const phone = String(value);
      return (
        <a
          href={`tel:${phone}`}
          className="font-medium text-sky-700 hover:underline dark:text-sky-300"
        >
          {phone}
        </a>
      );
    }

    case "BARCODE":
      return (
        <span className="inline-block font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-900 text-white">
          {String(value)}
        </span>
      );

    case "LONG_TEXT":
      return (
        <span className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
          {String(value)}
        </span>
      );

    default:
      return <span>{String(value)}</span>;
  }
}
