import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const rowSchema = z.object({
  barcode: z.string().min(1),
  name: z.string().min(1),
  internalCode: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  mfgDate: z.string().optional().nullable(),
  expDate: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

const importSchema = z.object({
  rows: z.array(rowSchema).min(1),
});

export async function POST(req: Request) {
  try {
    const parsed = importSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "File import không đúng định dạng (cần ít nhất Mã vạch và Tên SP)" },
        { status: 400 }
      );
    }

    let imported = 0;
    for (const row of parsed.data.rows) {
      const product = await prisma.product.upsert({
        where: { barcode: row.barcode.trim() },
        update: {
          name: row.name.trim(),
          internalCode: row.internalCode?.trim() || undefined,
          supplierName: row.supplierName?.trim() || undefined,
          alertDaysBefore: row.alertDaysBefore,
          ...(row.customData ? { customData: row.customData as object } : {}),
        },
        create: {
          barcode: row.barcode.trim(),
          name: row.name.trim(),
          internalCode: row.internalCode?.trim() || null,
          supplierName: row.supplierName?.trim() || null,
          alertDaysBefore: row.alertDaysBefore,
          customData: (row.customData ?? {}) as object,
        },
      });

      if (row.expDate) {
        const exp = new Date(row.expDate);
        if (!Number.isNaN(exp.getTime())) {
          await prisma.batch.create({
            data: {
              productId: product.id,
              mfgDate: row.mfgDate ? new Date(row.mfgDate) : null,
              expDate: exp,
              quantity: row.quantity ?? 1,
            },
          });
        }
      }
      imported++;
    }

    return NextResponse.json({ imported });
  } catch (error) {
    console.error("POST /api/products/import error:", error);
    return NextResponse.json({ error: "Không thể import dữ liệu Excel" }, { status: 500 });
  }
}
