"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  Info,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { useUndoToast } from "@/components/settings/SettingsContext";
import { cn } from "@/lib/utils";

export interface SmartPasteTargetField {
  key: string;
  label: string;
  required?: boolean;
}

export interface SmartPasteModalProps {
  entity: "SUPPLIER" | "PRODUCT";
  targetFields: SmartPasteTargetField[];
  onClose: () => void;
  onImported: () => Promise<void>;
}

interface SkippedExistingItem {
  code?: string | null;
  barcode?: string;
  name?: string | null;
  existingName?: string | null;
}

interface ImportReport {
  createdCount: number;
  duplicateInInputCount: number;
  skippedExisting: SkippedExistingItem[];
}

const BUILTIN_SUPPLIER_KEYS = new Set([
  "code",
  "name",
  "phone",
  "supportsReturn",
  "alertDaysBefore",
  "note",
]);

const BUILTIN_PRODUCT_KEYS = new Set([
  "barcode",
  "name",
  "internalCode",
  "supplierCode",
  "supplierName",
  "supplierId",
  "alertDaysBefore",
  "mfgDate",
  "expDate",
  "quantity",
]);

function normalizeToken(val: string): string {
  return val
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseDelimitedText(raw: string): string[][] {
  const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return [];

  const sample = lines.slice(0, 10).join("\n");
  const tabCount = (sample.match(/\t/g) ?? []).length;
  const commaCount = (sample.match(/,/g) ?? []).length;
  const semiCount = (sample.match(/;/g) ?? []).length;

  let delimiter = "\t";
  if (tabCount === 0) {
    if (commaCount >= semiCount && commaCount > 0) delimiter = ",";
    else if (semiCount > 0) delimiter = ";";
  }

  const matrix = lines.map((line) => parseCsvLine(line, delimiter));
  const maxCols = Math.max(1, ...matrix.map((r) => r.length));
  return matrix
    .map((r) => {
      const padded = [...r];
      while (padded.length < maxCols) padded.push("");
      return padded;
    })
    .filter((r) => r.some((cell) => cell.trim().length > 0));
}

const HEADER_TOKENS = new Set([
  "barcode",
  "ma vach",
  "ean",
  "upc",
  "ma ncc",
  "ma nha cung cap",
  "code",
  "ma",
  "ten",
  "name",
  "ten sp",
  "ten san pham",
  "ten ncc",
  "ten nha cung cap",
  "ma noi bo",
  "internalcode",
  "internal code",
  "nha cung cap",
  "ncc",
  "supplier",
  "so dien thoai",
  "sdt",
  "phone",
  "ho tro",
  "doi tra",
  "bao date",
  "ghi chu",
  "note",
  "hsd",
  "han su dung",
  "nsx",
  "so luong",
]);

function looksLikeHeaderRow(row: string[]): boolean {
  if (!row || row.length === 0) return false;
  let matches = 0;
  for (const cell of row) {
    const norm = normalizeToken(cell);
    if (!norm) continue;
    if (HEADER_TOKENS.has(norm)) {
      matches += 1;
      continue;
    }
    for (const token of HEADER_TOKENS) {
      if (token.length >= 4 && norm === token) {
        matches += 1;
        break;
      }
    }
  }
  return matches >= 1;
}

function matchHeaderToField(
  headerText: string,
  entity: "SUPPLIER" | "PRODUCT",
  targetFields: SmartPasteTargetField[]
): string | null {
  const norm = normalizeToken(headerText);
  if (!norm) return null;

  const available = new Set(targetFields.map((f) => f.key));

  // Direct match with target field label or key
  for (const f of targetFields) {
    if (
      normalizeToken(f.label) === norm ||
      normalizeToken(f.key) === norm
    ) {
      return f.key;
    }
  }

  const aliasList: [string[], string][] =
    entity === "SUPPLIER"
      ? [
          [["code", "ma ncc", "ma nha cung cap", "ma"], "code"],
          [["name", "ten ncc", "ten nha cung cap", "nha cung cap", "ten"], "name"],
          [["phone", "sdt", "so dien thoai", "dien thoai"], "phone"],
          [["supportsreturn", "ho tro", "doi tra", "ho tro doi tra"], "supportsReturn"],
          [["alertdaysbefore", "bao date", "ngay bao date"], "alertDaysBefore"],
          [["note", "ghi chu", "chinh sach"], "note"],
        ]
      : [
          [["barcode", "ma vach", "ean", "upc", "ean13"], "barcode"],
          [["name", "ten sp", "ten san pham", "ten hang", "ten"], "name"],
          [["internalcode", "ma noi bo", "ma hang", "sku"], "internalCode"],
          [["suppliercode", "ma ncc", "ma nha cung cap"], "supplierCode"],
          [["suppliername", "nha cung cap", "ten ncc", "ncc"], "supplierName"],
          [["alertdaysbefore", "bao date", "ngay bao date"], "alertDaysBefore"],
          [["expdate", "hsd", "han su dung"], "expDate"],
          [["mfgdate", "nsx", "ngay san xuat"], "mfgDate"],
          [["quantity", "so luong", "sl"], "quantity"],
        ];

  for (const [aliases, targetKey] of aliasList) {
    if (available.has(targetKey) && aliases.includes(norm)) {
      return targetKey;
    }
  }

  return null;
}

function guessMappings(
  rows: string[][],
  entity: "SUPPLIER" | "PRODUCT",
  targetFields: SmartPasteTargetField[]
): { mappings: string[]; isHeader: boolean } {
  const colCount = rows[0]?.length ?? 0;
  const mappings = Array.from({ length: colCount }, () => "");
  if (colCount === 0) return { mappings, isHeader: false };

  const isHeader = looksLikeHeaderRow(rows[0]);
  const used = new Set<string>();

  if (isHeader) {
    rows[0].forEach((cell, idx) => {
      const matched = matchHeaderToField(cell, entity, targetFields);
      if (matched && !used.has(matched)) {
        mappings[idx] = matched;
        used.add(matched);
      }
    });
  }

  // Fallback positional defaults for unmapped columns
  const available = new Set(targetFields.map((f) => f.key));
  const defaults =
    entity === "SUPPLIER"
      ? ["code", "name", "phone", "note"]
      : ["barcode", "name", "internalCode", "supplierName"];

  defaults.forEach((key, idx) => {
    if (idx < colCount && !mappings[idx] && available.has(key) && !used.has(key)) {
      mappings[idx] = key;
      used.add(key);
    }
  });

  return { mappings, isHeader };
}

function parseBooleanInput(raw: string): boolean {
  const norm = raw.trim().toLowerCase();
  if (!norm) return true;
  if (["0", "false", "no", "khong", "không", "k", "n"].includes(norm)) {
    return false;
  }
  return true;
}

export function SmartPasteModal({
  entity,
  targetFields,
  onClose,
  onImported,
}: SmartPasteModalProps) {
  const { showToast } = useUndoToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState("");
  const [matrix, setMatrix] = useState<string[][]>([]);
  const [colMappings, setColMappings] = useState<string[]>([]);
  const [skipHeader, setSkipHeader] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<string>("");

  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);

  const applyParsedMatrix = (rows: string[][], label: string) => {
    setError(null);
    setReport(null);
    if (rows.length === 0) {
      setMatrix([]);
      setColMappings([]);
      setSkipHeader(false);
      setSourceLabel("");
      return;
    }
    const { mappings, isHeader } = guessMappings(rows, entity, targetFields);
    setMatrix(rows);
    setColMappings(mappings);
    setSkipHeader(isHeader);
    setSourceLabel(label);
  };

  const handlePasteTextChange = (text: string) => {
    setRawText(text);
    const parsed = parseDelimitedText(text);
    applyParsedMatrix(parsed, parsed.length > 0 ? "Dán trực tiếp (TSV/CSV)" : "");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        setError("File không có trang tính hợp lệ");
        return;
      }
      const sheet = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
      });

      const nonEmpty = rawRows
        .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : []))
        .filter((r) => r.some((cell) => cell.length > 0));

      if (nonEmpty.length === 0) {
        setError("File Excel/CSV không có dữ liệu");
        return;
      }

      const maxCols = Math.max(1, ...nonEmpty.map((r) => r.length));
      const normalized = nonEmpty.map((r) => {
        const padded = [...r];
        while (padded.length < maxCols) padded.push("");
        return padded;
      });

      setRawText("");
      applyParsedMatrix(normalized, `Tệp: ${file.name}`);
    } catch {
      setError("Không thể đọc file Excel/CSV. Hãy kiểm tra lại định dạng tệp.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const dataRows = useMemo(
    () => (skipHeader ? matrix.slice(1) : matrix),
    [matrix, skipHeader]
  );

  const previewRows = useMemo(() => matrix.slice(0, 5), [matrix]);
  const colCount = matrix[0]?.length ?? 0;

  const handleImportSubmit = async () => {
    setError(null);
    if (dataRows.length === 0) {
      setError("Không có dòng dữ liệu nào để nhập.");
      return;
    }

    const mappedKeys = new Set(colMappings.filter(Boolean));
    if (entity === "SUPPLIER") {
      if (!mappedKeys.has("code") && !mappedKeys.has("name")) {
        setError("Vui lòng ánh xạ ít nhất cột Mã NCC hoặc Tên NCC.");
        return;
      }
    } else if (!mappedKeys.has("barcode")) {
      setError("Vui lòng ánh xạ cột Mã vạch (Barcode) — bắt buộc.");
      return;
    }

    const builtinSet =
      entity === "SUPPLIER" ? BUILTIN_SUPPLIER_KEYS : BUILTIN_PRODUCT_KEYS;

    const payloadRows = dataRows
      .map((row) => {
        const record: Record<string, unknown> = {};
        const customData: Record<string, unknown> = {};

        colMappings.forEach((fieldKey, idx) => {
          if (!fieldKey) return;
          const val = (row[idx] ?? "").trim();
          if (!val) return;

          if (builtinSet.has(fieldKey)) {
            if (fieldKey === "supportsReturn") {
              record[fieldKey] = parseBooleanInput(val);
            } else if (
              fieldKey === "alertDaysBefore" ||
              fieldKey === "quantity"
            ) {
              const num = Number(val);
              if (Number.isFinite(num)) record[fieldKey] = num;
            } else {
              record[fieldKey] = val;
            }
          } else {
            customData[fieldKey] = val;
          }
        });

        if (Object.keys(customData).length > 0) {
          record.customData = customData;
        }
        return record;
      })
      .filter((rec) =>
        entity === "SUPPLIER"
          ? Boolean(rec.code || rec.name)
          : Boolean(rec.barcode)
      );

    if (payloadRows.length === 0) {
      setError("Không có dòng hợp lệ nào sau khi lọc cột bắt buộc.");
      return;
    }

    setImporting(true);
    try {
      const endpoint =
        entity === "SUPPLIER" ? "/api/suppliers/import" : "/api/products/import";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: payloadRows }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<ImportReport> & {
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Nhập dữ liệu thất bại");
        return;
      }

      const finalReport: ImportReport = {
        createdCount: data.createdCount ?? 0,
        duplicateInInputCount: data.duplicateInInputCount ?? 0,
        skippedExisting: Array.isArray(data.skippedExisting)
          ? data.skippedExisting
          : [],
      };
      setReport(finalReport);
      await onImported();

      showToast(
        `Đã nhập mới ${finalReport.createdCount} ${
          entity === "SUPPLIER" ? "nhà cung cấp" : "sản phẩm"
        }`
      );
    } catch {
      setError("Lỗi kết nối máy chủ khi nhập dữ liệu.");
    } finally {
      setImporting(false);
    }
  };

  const resetAll = () => {
    setRawText("");
    setMatrix([]);
    setColMappings([]);
    setSkipHeader(false);
    setSourceLabel("");
    setReport(null);
    setError(null);
  };

  const entityLabel =
    entity === "SUPPLIER" ? "Nhà cung cấp (NCC)" : "Danh mục Sản phẩm";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="fuji-card w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#2C1D14] text-[#FDF6EC] border-b border-[#4B3426]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F58220] text-white flex items-center justify-center shrink-0 shadow">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold truncate">
                Dán / Nhập Excel thông minh — {entityLabel}
              </h2>
              <p className="text-xs text-[#E6D5C3]/85 truncate">
                Copy trực tiếp từ Excel hoặc chọn tệp .xlsx/.csv • Tự khử trùng & bảo toàn mã đã có
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#3B281C] hover:bg-[#4B3324] text-[#FDF6EC]"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {report ? (
            /* Báo cáo kết quả chi tiết */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300">
                  <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Thêm mới thành công</span>
                  </div>
                  <div className="text-3xl font-black text-emerald-700 mt-1">
                    {report.createdCount}
                  </div>
                  <div className="text-xs text-emerald-800/80 mt-0.5">
                    Bản ghi mới đã lưu vào hệ thống
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300">
                  <div className="flex items-center gap-2 text-amber-800 text-xs font-bold uppercase">
                    <Info className="w-4 h-4" />
                    <span>Trùng ngay trong dữ liệu dán</span>
                  </div>
                  <div className="text-3xl font-black text-amber-700 mt-1">
                    {report.duplicateInInputCount}
                  </div>
                  <div className="text-xs text-amber-900/75 mt-0.5">
                    Dòng lặp y hệt đã tự động lọc bỏ
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#FAF3E8] border border-[#D9C3AC]">
                  <div className="flex items-center gap-2 text-[#6B5344] text-xs font-bold uppercase">
                    <AlertTriangle className="w-4 h-4 text-[#F58220]" />
                    <span>Đã tồn tại trong hệ thống</span>
                  </div>
                  <div className="text-3xl font-black text-[#2A1A10] mt-1">
                    {report.skippedExisting.length}
                  </div>
                  <div className="text-xs text-[#6B5344] mt-0.5">
                    Giữ nguyên dữ liệu cũ, không ghi đè
                  </div>
                </div>
              </div>

              {report.skippedExisting.length > 0 && (
                <div className="rounded-2xl border border-[#E6D5C3] overflow-hidden bg-white">
                  <div className="px-4 py-3 bg-[#FAF3E8] border-b border-[#E6D5C3] flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#2A1A10]">
                      Danh sách mã ĐÃ TỒN TẠI (được giữ nguyên dữ liệu cũ)
                    </span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F58220]/15 text-[#B45309]">
                      {report.skippedExisting.length} mục
                    </span>
                  </div>
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#FAF3E8]/70 border-b border-[#E6D5C3] text-xs uppercase text-[#6B5344]">
                        <tr>
                          <th className="px-4 py-2.5">
                            {entity === "SUPPLIER" ? "Mã NCC" : "Mã vạch"}
                          </th>
                          <th className="px-4 py-2.5">Tên trong file dán</th>
                          <th className="px-4 py-2.5">Tên hiện có trong hệ thống</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E4D6]">
                        {report.skippedExisting.map((item, i) => (
                          <tr key={`${item.barcode ?? item.code ?? ""}-${i}`}>
                            <td className="px-4 py-2 font-mono font-bold text-[#2A1A10]">
                              {entity === "SUPPLIER"
                                ? item.code || "—"
                                : item.barcode || "—"}
                            </td>
                            <td className="px-4 py-2 text-[#6B5344]">
                              {item.name || "—"}
                            </td>
                            <td className="px-4 py-2 font-semibold text-[#2A1A10]">
                              {item.existingName || "Chưa đặt tên"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={resetAll}
                  className="fuji-btn-wood text-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Nhập thêm đợt khác</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="fuji-btn-green text-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Hoàn tất & Đóng</span>
                </button>
              </div>
            </div>
          ) : (
            /* Bước 1 & 2: Dán/Chọn file + Ánh xạ cột */
            <>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="lg:col-span-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2A1A10]">
                      <ClipboardPaste className="w-4 h-4 text-[#F58220]" />
                      <span>Cách 1: Dán trực tiếp từ Excel / Google Sheets (Ctrl+V)</span>
                    </label>
                    {rawText && (
                      <button
                        type="button"
                        onClick={resetAll}
                        className="text-xs font-semibold text-[#6B5344] hover:text-red-600"
                      >
                        Xoá trắng
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={5}
                    value={rawText}
                    onChange={(e) => handlePasteTextChange(e.target.value)}
                    placeholder={
                      entity === "SUPPLIER"
                        ? "Ví dụ bôi đen nhiều dòng trong Excel rồi Ctrl+V vào đây:\n254000001436\tCông ty cổ phần thực phẩm Thủy Tạ (Kem)\n254000001436\tCông ty cổ phần thực phẩm Thủy Tạ (Kem)"
                        : "Ví dụ bôi đen từ Excel rồi Ctrl+V vào đây:\n8934673100123\tSữa tươi Vinamilk 1L\tSP001\n8936036020115\tSữa chua uống TH\tSP002"
                    }
                    className="fuji-input font-mono text-xs sm:text-sm min-h-[120px] py-2.5"
                  />
                </div>

                <div className="flex flex-col justify-between p-4 rounded-2xl bg-[#FAF3E8] border border-dashed border-[#C9AF95] space-y-3">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#2A1A10] flex items-center gap-1.5">
                      <Upload className="w-4 h-4 text-[#4DA32F]" />
                      <span>Cách 2: Chọn file .xlsx / .csv</span>
                    </div>
                    <p className="text-xs text-[#6B5344]">
                      Đọc trực tiếp sheet đầu tiên của file Excel hoặc CSV, sau đó cho phép ánh xạ cột.
                    </p>
                  </div>

                  <input
                    ref={fileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="fuji-btn-wood w-full text-sm"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#F58220]" />
                    <span>Chọn tệp Excel / CSV</span>
                  </button>

                  {sourceLabel && (
                    <div className="text-xs font-semibold text-[#4DA32F] bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 truncate">
                      {sourceLabel} ({matrix.length} dòng)
                    </div>
                  )}
                </div>
              </div>

              {matrix.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF3E8] border border-[#E6D5C3]">
                    <div>
                      <div className="text-sm font-extrabold text-[#2A1A10]">
                        Bước 2: Ánh xạ cột (Xem trước {previewRows.length}/{matrix.length} dòng đầu)
                      </div>
                      <div className="text-xs text-[#6B5344]">
                        Chọn trường đích tương ứng ở đầu mỗi cột • Sẽ nhập{" "}
                        <strong className="text-[#2A1A10]">{dataRows.length}</strong> dòng dữ liệu
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#D9C3AC] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={skipHeader}
                        onChange={(e) => setSkipHeader(e.target.checked)}
                        className="w-4 h-4 accent-[#F58220]"
                      />
                      <span className="text-xs sm:text-sm font-bold text-[#2A1A10]">
                        Bỏ qua dòng tiêu đề đầu tiên
                      </span>
                    </label>
                  </div>

                  <div className="rounded-2xl border border-[#E6D5C3] overflow-x-auto bg-white">
                    <table className="w-full text-xs sm:text-sm text-left">
                      <thead className="bg-[#2C1D14] text-[#FDF6EC]">
                        <tr>
                          <th className="px-3 py-2.5 text-xs font-semibold w-12">#</th>
                          {Array.from({ length: colCount }).map((_, colIdx) => (
                            <th key={colIdx} className="px-3 py-2.5 min-w-[180px]">
                              <div className="text-[11px] text-[#E6D5C3]/80 font-semibold mb-1">
                                Cột {colIdx + 1}
                              </div>
                              <select
                                value={colMappings[colIdx] ?? ""}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setColMappings((prev) =>
                                    prev.map((v, i) => (i === colIdx ? nextVal : v))
                                  );
                                }}
                                className={cn(
                                  "w-full rounded-lg px-2.5 py-1.5 text-xs font-bold border focus:outline-none focus:ring-2 focus:ring-[#F58220]",
                                  colMappings[colIdx]
                                    ? "bg-[#FFFBF5] text-[#2A1A10] border-[#F58220]"
                                    : "bg-[#3B281C] text-[#E6D5C3] border-[#593D2D]"
                                )}
                              >
                                <option value="">-- Bỏ qua cột --</option>
                                {targetFields.map((tf) => (
                                  <option key={tf.key} value={tf.key}>
                                    {tf.label}
                                    {tf.required ? " *" : ""}
                                  </option>
                                ))}
                              </select>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E4D6]">
                        {previewRows.map((row, rowIdx) => {
                          const isSkippedHeader = skipHeader && rowIdx === 0;
                          return (
                            <tr
                              key={rowIdx}
                              className={cn(
                                isSkippedHeader
                                  ? "bg-amber-50/70 text-[#6B5344] line-through opacity-75"
                                  : "hover:bg-[#FFFBF5]"
                              )}
                            >
                              <td className="px-3 py-2 text-xs font-mono text-[#6B5344]">
                                {isSkippedHeader ? "Tiêu đề" : rowIdx + 1}
                              </td>
                              {Array.from({ length: colCount }).map((_, colIdx) => (
                                <td
                                  key={colIdx}
                                  className="px-3 py-2 text-[#2A1A10] max-w-[260px] truncate"
                                  title={row[colIdx] || ""}
                                >
                                  {row[colIdx] || <span className="text-slate-300">—</span>}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E6D5C3]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-[#D9C3AC] text-sm font-bold text-[#6B5344] hover:bg-[#FAF3E8]"
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  disabled={importing || dataRows.length === 0}
                  onClick={() => void handleImportSubmit()}
                  className="fuji-btn-primary text-sm"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang nhập dữ liệu...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Nhập dữ liệu ({dataRows.length} dòng)</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
