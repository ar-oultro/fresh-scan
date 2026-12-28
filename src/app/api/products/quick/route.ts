import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const quickCreateSchema = z.object({
  barcode: z.string().min(1, "Thiếu mã vạch"),
  name: z.string().min(1, "Thiếu tên sản phẩm"),
  internalCode: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  defaultHandlingRuleId: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
  initialBatch: z
    .object({
      mfgDate: z.string().optional().nullable(),
      expDate: z.string().min(1, "Thiếu HSD"),
      quantity: z.coerce.number().int().min(1).default(1),
    })
    .optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = quickCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const sup = data.supplierId
      ? await prisma.supplier.findUnique({ where: { id: data.supplierId } })
      : null;

    const product = await prisma.product.create({
      data: {
        barcode: data.barcode.trim(),
        name: data.name.trim(),
        internalCode: data.internalCode?.trim() || null,
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? (data.supplierName?.trim() || null),
        alertDaysBefore: data.alertDaysBefore ?? sup?.alertDaysBefore ?? 7,
        defaultHandlingRuleId: data.defaultHandlingRuleId || null,
        customData: (data.customData ?? {}) as object,
        ...(data.initialBatch
          ? {
              batches: {
                create: {
                  mfgDate: data.initialBatch.mfgDate
                    ? new Date(data.initialBatch.mfgDate)
                    : null,
                  expDate: new Date(data.initialBatch.expDate),
                  quantity: data.initialBatch.quantity,
                  handlingRuleId: data.defaultHandlingRuleId || null,
                },
              },
            }
          : {}),
      },
      include: {
        supplier: true,
        defaultHandlingRule: true,
        batches: {
          where: { status: "ACTIVE" },
          include: { handlingRule: true },
          orderBy: { expDate: "asc" },
        },
      },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    console.error("POST /api/products/quick error:", error);
    return NextResponse.json(
      { error: "Không thể tạo sản phẩm (có thể mã vạch đã tồn tại)" },
      { status: 500 }
    );
  }
}
