import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const rowSchema = z.object({
  barcode: z.string().trim().min(1),
  name: z.string().optional().nullable(),
  internalCode: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  supplierCode: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  alertDaysBefore: z.union([z.number(), z.string()]).optional().nullable(),
  defaultHandlingRuleId: z.string().optional().nullable(),
  imageData: z.string().optional().nullable(),
  mapZoneIds: z.array(z.string()).optional(),
  mfgDate: z.string().optional().nullable(),
  expDate: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

const importSchema = z.object({
  rows: z.array(rowSchema).min(1, "Danh sách nhập đang trống"),
});

function parseAlertDays(val: unknown, fallback = 7): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(0, Math.round(val));
  }
  if (typeof val === "string" && val.trim()) {
    const num = Number(val.trim());
    if (Number.isFinite(num)) return Math.max(0, Math.round(num));
  }
  return fallback;
}

export async function POST(req: Request) {
  try {
    const parsed = importSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Dữ liệu import không đúng định dạng (cần ít nhất Mã vạch)",
        },
        { status: 400 }
      );
    }

    // 1. Khử trùng ngay trong dữ liệu đầu vào theo barcode
    const seenBarcodes = new Set<string>();
    let duplicateInInputCount = 0;
    const dedupedRows: z.infer<typeof rowSchema>[] = [];

    for (const row of parsed.data.rows) {
      const cleanBarcode = row.barcode.trim();
      if (!cleanBarcode) continue;
      if (seenBarcodes.has(cleanBarcode)) {
        duplicateInInputCount += 1;
        continue;
      }
      seenBarcodes.add(cleanBarcode);
      dedupedRows.push({ ...row, barcode: cleanBarcode });
    }

    // 2. Lấy danh sách SP & NCC hiện có trong DB để đối chiếu
    const [existingProducts, suppliers] = await Promise.all([
      prisma.product.findMany({ select: { barcode: true, name: true } }),
      prisma.supplier.findMany({
        select: { id: true, code: true, name: true, alertDaysBefore: true },
      }),
    ]);

    const existingByBarcode = new Map<string, { barcode: string; name: string | null }>();
    for (const p of existingProducts) {
      existingByBarcode.set(p.barcode.trim(), p);
    }

    const supplierById = new Map<string, (typeof suppliers)[number]>();
    const supplierByCode = new Map<string, (typeof suppliers)[number]>();
    const supplierByName = new Map<string, (typeof suppliers)[number]>();

    for (const s of suppliers) {
      supplierById.set(s.id, s);
      if (s.code?.trim()) {
        supplierByCode.set(s.code.trim().toLowerCase(), s);
      }
      if (s.name?.trim()) {
        supplierByName.set(s.name.trim().toLowerCase(), s);
      }
    }

    const skippedExisting: {
      barcode: string;
      name: string | null;
      existingName: string | null;
    }[] = [];
    let createdCount = 0;

    for (const row of dedupedRows) {
      const existing = existingByBarcode.get(row.barcode);
      if (existing) {
        skippedExisting.push({
          barcode: row.barcode,
          name: row.name?.trim() || null,
          existingName: existing.name,
        });
        continue;
      }

      const matchedSup =
        (row.supplierId ? supplierById.get(row.supplierId) : undefined) ??
        (row.supplierCode?.trim()
          ? supplierByCode.get(row.supplierCode.trim().toLowerCase())
          : undefined) ??
        (row.supplierName?.trim()
          ? supplierByName.get(row.supplierName.trim().toLowerCase())
          : undefined);

      const cleanZones = Array.from(
        new Set((row.mapZoneIds ?? []).map((zId) => zId.trim()).filter(Boolean))
      );

      const exp = row.expDate ? new Date(row.expDate) : null;
      const hasValidExp = Boolean(exp && !Number.isNaN(exp.getTime()));

      await prisma.product.create({
        data: {
          barcode: row.barcode,
          name: row.name?.trim() || null,
          internalCode: row.internalCode?.trim() || null,
          imageData: row.imageData || null,
          mapZoneId: cleanZones[0] ?? null,
          mapZoneIds: cleanZones as Prisma.InputJsonValue,
          supplierId: matchedSup?.id ?? null,
          supplierName: matchedSup?.name ?? (row.supplierName?.trim() || null),
          alertDaysBefore: parseAlertDays(
            row.alertDaysBefore,
            matchedSup?.alertDaysBefore ?? 7
          ),
          defaultHandlingRuleId: row.defaultHandlingRuleId || null,
          customData: (row.customData ?? {}) as Prisma.InputJsonValue,
          ...(hasValidExp && exp
            ? {
                batches: {
                  create: {
                    mfgDate: row.mfgDate ? new Date(row.mfgDate) : null,
                    expDate: exp,
                    quantity: row.quantity ?? 1,
                    handlingRuleId: row.defaultHandlingRuleId || null,
                  },
                },
              }
            : {}),
        },
      });

      existingByBarcode.set(row.barcode, {
        barcode: row.barcode,
        name: row.name?.trim() || null,
      });
      createdCount += 1;
    }

    await prisma.auditLog.create({
      data: {
        action: "IMPORT",
        entityType: "PRODUCT",
        summary: `Import sản phẩm: thêm mới ${createdCount}, trùng trong dữ liệu ${duplicateInInputCount}, đã tồn tại ${skippedExisting.length}`,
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
    console.error("POST /api/products/import error:", error);
    return NextResponse.json(
      { error: "Không thể import danh sách sản phẩm" },
      { status: 500 }
    );
  }
}
