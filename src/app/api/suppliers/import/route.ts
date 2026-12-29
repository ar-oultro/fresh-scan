import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const rowSchema = z.object({
  code: z.string().optional().nullable(),
  name: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  supportsReturn: z.union([z.boolean(), z.string(), z.number()]).optional().nullable(),
  alertDaysBefore: z.union([z.number(), z.string()]).optional().nullable(),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

const importSchema = z.object({
  rows: z.array(rowSchema).min(1, "Danh sách nhập đang trống"),
});

function parseSupportsReturn(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") {
    const norm = val.trim().toLowerCase();
    if (!norm) return true;
    if (["false", "0", "no", "không", "khong", "k", "n"].includes(norm)) {
      return false;
    }
  }
  return true;
}

function parseAlertDays(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  if (typeof val === "string" && val.trim()) {
    const num = Number(val.trim());
    if (Number.isFinite(num)) return Math.max(0, Math.round(num));
  }
  return 7;
}

export async function POST(req: Request) {
  try {
    const parsed = importSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu import không hợp lệ" },
        { status: 400 }
      );
    }

    // 1. Khử trùng ngay trong dữ liệu đầu vào
    const seenCodes = new Set<string>();
    const seenNames = new Set<string>();
    let duplicateInInputCount = 0;

    interface CleanSupplierRow {
      code: string | null;
      name: string;
      phone: string | null;
      supportsReturn: boolean;
      alertDaysBefore: number;
      note: string | null;
      customData: Record<string, unknown>;
    }

    const dedupedRows: CleanSupplierRow[] = [];

    for (const raw of parsed.data.rows) {
      const cleanCode = raw.code?.trim() || "";
      const cleanName = raw.name?.trim() || "";

      if (!cleanCode && !cleanName) {
        continue;
      }

      if (cleanCode) {
        const codeKey = cleanCode.toLowerCase();
        if (seenCodes.has(codeKey)) {
          duplicateInInputCount += 1;
          continue;
        }
        seenCodes.add(codeKey);
        if (cleanName) {
          seenNames.add(cleanName.toLowerCase());
        }
      } else {
        const nameKey = cleanName.toLowerCase();
        if (seenNames.has(nameKey)) {
          duplicateInInputCount += 1;
          continue;
        }
        seenNames.add(nameKey);
      }

      dedupedRows.push({
        code: cleanCode || null,
        name: cleanName || cleanCode,
        phone: raw.phone?.trim() || null,
        supportsReturn: parseSupportsReturn(raw.supportsReturn),
        alertDaysBefore: parseAlertDays(raw.alertDaysBefore),
        note: raw.note?.trim() || null,
        customData: raw.customData ?? {},
      });
    }

    // 2. Đối chiếu với dữ liệu hiện có trong DB (giữ nguyên bản cũ)
    const existingSuppliers = await prisma.supplier.findMany({
      select: { id: true, code: true, name: true },
    });

    const existingByCode = new Map<string, { code: string | null; name: string }>();
    const existingByName = new Map<string, { code: string | null; name: string }>();

    for (const s of existingSuppliers) {
      if (s.code && s.code.trim()) {
        existingByCode.set(s.code.trim().toLowerCase(), s);
      }
      if (s.name && s.name.trim()) {
        existingByName.set(s.name.trim().toLowerCase(), s);
      }
    }

    const skippedExisting: {
      code: string | null;
      name: string;
      existingName: string;
    }[] = [];
    const toCreate: Prisma.SupplierCreateManyInput[] = [];

    for (const row of dedupedRows) {
      const matchedByCode = row.code
        ? existingByCode.get(row.code.toLowerCase())
        : undefined;
      const matchedByName = row.name
        ? existingByName.get(row.name.toLowerCase())
        : undefined;
      const matched = matchedByCode ?? matchedByName;

      if (matched) {
        skippedExisting.push({
          code: row.code ?? matched.code ?? null,
          name: row.name,
          existingName: matched.name,
        });
        continue;
      }

      toCreate.push({
        code: row.code,
        name: row.name,
        phone: row.phone,
        supportsReturn: row.supportsReturn,
        alertDaysBefore: row.alertDaysBefore,
        note: row.note,
        customData: row.customData as Prisma.InputJsonValue,
      });

      if (row.code) {
        existingByCode.set(row.code.toLowerCase(), {
          code: row.code,
          name: row.name,
        });
      }
      existingByName.set(row.name.toLowerCase(), {
        code: row.code,
        name: row.name,
      });
    }

    let createdCount = 0;
    if (toCreate.length > 0) {
      const result = await prisma.supplier.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      createdCount = result.count;
    }

    await prisma.auditLog.create({
      data: {
        action: "IMPORT",
        entityType: "SUPPLIER",
        summary: `Import NCC: thêm mới ${createdCount}, trùng trong dữ liệu ${duplicateInInputCount}, đã tồn tại ${skippedExisting.length}`,
        afterData: {
          createdCount,
          duplicateInInputCount,
          skippedExistingCount: skippedExisting.length,
        },
      },
    });

    return NextResponse.json({
      createdCount,
      duplicateInInputCount,
      skippedExisting,
    });
  } catch (error) {
    console.error("POST /api/suppliers/import error:", error);
    return NextResponse.json(
      { error: "Không thể import danh sách nhà cung cấp" },
      { status: 500 }
    );
  }
}
