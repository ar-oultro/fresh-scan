import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const VALID_SCOPES = [
  "CATALOG",
  "PRODUCT",
  "PENDING",
  "SUPPLIER",
  "HANDLING_RULE",
  "USER",
] as const;

const VALID_FIELD_TYPES = [
  "TEXT",
  "LONG_TEXT",
  "RICH_TEXT",
  "NUMBER",
  "DATE",
  "DATETIME",
  "MFG_DURATION",
  "SELECT",
  "MULTI_SELECT",
  "BOOLEAN",
  "IMAGE",
  "MAP_ZONES",
  "CURRENCY",
  "PHONE",
  "BARCODE",
] as const;

type ScopeType = (typeof VALID_SCOPES)[number];
type FieldType = (typeof VALID_FIELD_TYPES)[number];

interface SystemFieldDef {
  key: string;
  label: string;
  fieldType: FieldType;
  isKey?: boolean;
  isRequired?: boolean;
  showOnScan?: boolean;
  showInTable?: boolean;
}

const SYSTEM_FIELDS_BY_SCOPE: Partial<Record<ScopeType, SystemFieldDef[]>> = {
  CATALOG: [
    { key: "barcode", label: "Mã vạch", fieldType: "BARCODE", isKey: true, isRequired: true },
    { key: "name", label: "Tên sản phẩm", fieldType: "TEXT", isRequired: false },
    { key: "imageData", label: "Hình ảnh", fieldType: "IMAGE" },
    { key: "internalCode", label: "Mã nội bộ", fieldType: "TEXT" },
    { key: "supplierId", label: "Nhà cung cấp", fieldType: "SELECT" },
    { key: "mapZoneIds", label: "Vị trí sơ đồ", fieldType: "MAP_ZONES" },
    { key: "defaultHandlingRuleId", label: "Phương án xử lý", fieldType: "SELECT" },
    { key: "alertDaysBefore", label: "Ngày báo date", fieldType: "NUMBER" },
  ],
  PRODUCT: [
    { key: "barcode", label: "Mã vạch", fieldType: "BARCODE", isKey: true, isRequired: true },
    { key: "name", label: "Tên sản phẩm", fieldType: "TEXT", isRequired: false },
    { key: "imageData", label: "Hình ảnh", fieldType: "IMAGE" },
    { key: "expDate", label: "HSD gần nhất", fieldType: "DATE" },
    { key: "mfgDate", label: "NSX", fieldType: "DATE" },
    { key: "quantity", label: "Tổng tồn", fieldType: "NUMBER" },
    { key: "mapZoneIds", label: "Vị trí sơ đồ", fieldType: "MAP_ZONES" },
    { key: "supplierId", label: "Nhà cung cấp", fieldType: "SELECT" },
    { key: "defaultHandlingRuleId", label: "Phương án xử lý", fieldType: "SELECT" },
  ],
  SUPPLIER: [
    { key: "code", label: "Mã NCC", fieldType: "TEXT", isKey: true, isRequired: true },
    { key: "name", label: "Tên nhà cung cấp", fieldType: "TEXT", isRequired: true },
    { key: "phone", label: "Số điện thoại", fieldType: "PHONE" },
    { key: "supportsReturn", label: "Hỗ trợ đổi trả", fieldType: "BOOLEAN" },
    { key: "alertDaysBefore", label: "Ngày báo date", fieldType: "NUMBER" },
    { key: "note", label: "Ghi chú", fieldType: "RICH_TEXT" },
  ],
  PENDING: [
    { key: "barcode", label: "Mã vạch", fieldType: "BARCODE", isKey: true, isRequired: true },
    { key: "name", label: "Tên sản phẩm", fieldType: "TEXT" },
    { key: "expDate", label: "HSD", fieldType: "DATE" },
    { key: "quantity", label: "Số lượng thu", fieldType: "NUMBER" },
    { key: "status", label: "Trạng thái", fieldType: "SELECT" },
    { key: "note", label: "Ghi chú", fieldType: "RICH_TEXT" },
  ],
  HANDLING_RULE: [
    { key: "name", label: "Tên phương án", fieldType: "TEXT", isKey: true, isRequired: true },
    { key: "daysBeforeExpiry", label: "Số ngày trước HSD", fieldType: "NUMBER" },
    { key: "color", label: "Màu sắc", fieldType: "TEXT" },
    { key: "description", label: "Mô tả", fieldType: "RICH_TEXT" },
  ],
};

const fieldSchema = z.object({
  scope: z.enum(VALID_SCOPES).default("PRODUCT"),
  label: z.string().trim().min(1, "Thiếu tên cột"),
  key: z.string().trim().optional(),
  fieldType: z.enum(VALID_FIELD_TYPES).default("TEXT"),
  options: z.unknown().optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
  defaultValue: z.string().optional().nullable(),
  isRequired: z.boolean().default(false),
  showOnScan: z.boolean().default(true),
  showInTable: z.boolean().default(true),
});

function toSlugKey(input: string) {
  return (
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || `col_${Date.now()}`
  );
}

async function ensureSystemFieldsForScope(scope: string) {
  const defs = SYSTEM_FIELDS_BY_SCOPE[scope as ScopeType];
  if (!defs || defs.length === 0) return;

  const existing = await prisma.customField.findMany({
    where: { scope },
    select: { key: true, isSystem: true, isKey: true },
  });

  if (existing.some((f) => f.isSystem)) {
    return;
  }

  const existingKeys = new Set(existing.map((f) => f.key));
  const hasKeyAlready = existing.some((f) => f.isKey);

  const toCreate = defs
    .map((def, index) => ({ def, index }))
    .filter(({ def }) => !existingKeys.has(def.key))
    .map(({ def, index }) => ({
      scope,
      key: def.key,
      label: def.label,
      fieldType: def.fieldType,
      isSystem: true,
      isKey: !hasKeyAlready && Boolean(def.isKey),
      isRequired: Boolean(def.isRequired ?? def.isKey),
      showOnScan: def.showOnScan ?? true,
      showInTable: def.showInTable ?? true,
      sortOrder: index,
      config: {},
    }));

  if (toCreate.length > 0) {
    await prisma.customField.createMany({
      data: toCreate,
      skipDuplicates: true,
    });
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "PRODUCT";

    if (!VALID_SCOPES.includes(scope as ScopeType)) {
      return NextResponse.json({ error: "Scope không hợp lệ" }, { status: 400 });
    }

    await ensureSystemFieldsForScope(scope);

    const items = await prisma.customField.findMany({
      where: { scope },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/custom-fields error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách cột động" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = fieldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cột không hợp lệ" },
        { status: 400 }
      );
    }

    const {
      scope,
      label,
      key: rawKey,
      fieldType,
      options,
      config,
      defaultValue,
      isRequired,
      showOnScan,
      showInTable,
    } = parsed.data;

    await ensureSystemFieldsForScope(scope);

    let key: string;
    if (rawKey && rawKey.trim().length > 0) {
      key = toSlugKey(rawKey.trim());
      const dup = await prisma.customField.findUnique({
        where: { scope_key: { scope, key } },
      });
      if (dup) {
        return NextResponse.json(
          { error: `Mã cột "${key}" đã tồn tại trong bảng này` },
          { status: 400 }
        );
      }
    } else {
      const baseKey = toSlugKey(label);
      key = baseKey;
      let suffix = 2;
      while (
        await prisma.customField.findUnique({
          where: { scope_key: { scope, key } },
          select: { id: true },
        })
      ) {
        key = `${baseKey}_${suffix}`;
        suffix += 1;
      }
    }

    const maxOrder = await prisma.customField.aggregate({
      where: { scope },
      _max: { sortOrder: true },
    });
    const nextSortOrder = (maxOrder._max.sortOrder ?? -1) + 1;

    const optionsValue =
      options === null
        ? Prisma.DbNull
        : options !== undefined
          ? (options as Prisma.InputJsonValue)
          : undefined;

    const item = await prisma.customField.create({
      data: {
        scope,
        key,
        label,
        fieldType,
        options: optionsValue,
        config: (config ?? {}) as Prisma.InputJsonValue,
        defaultValue: defaultValue ?? null,
        isSystem: false,
        isKey: false,
        isRequired,
        showOnScan,
        showInTable,
        sortOrder: nextSortOrder,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/custom-fields error:", error);
    return NextResponse.json(
      { error: "Không thể tạo cột mới (có thể trùng mã cột)" },
      { status: 500 }
    );
  }
}
