import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const optionalNullablePullDays = z.preprocess(
  (v) => (v === undefined ? undefined : v === null || v === "" ? null : v),
  z.coerce.number().int().min(0).nullable().optional()
);

const quickCreateSchema = z.object({
  barcode: z.string().trim().min(1, "Thiếu mã vạch"),
  name: z.string().optional().nullable(),
  internalCode: z.string().optional().nullable(),
  imageData: z.string().optional().nullable(),
  mapZoneIds: z.array(z.string()).optional().default([]),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  pullDaysBefore: optionalNullablePullDays,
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

    const cleanZones = Array.from(
      new Set(data.mapZoneIds.map((zId) => zId.trim()).filter(Boolean))
    );

    const product = await prisma.product.create({
      data: {
        barcode: data.barcode.trim(),
        name: data.name?.trim() || null,
        internalCode: data.internalCode?.trim() || null,
        imageData: data.imageData || null,
        mapZoneId: cleanZones[0] ?? null,
        mapZoneIds: cleanZones as Prisma.InputJsonValue,
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? (data.supplierName?.trim() || null),
        pullDaysBefore: data.pullDaysBefore ?? null,
        alertDaysBefore: data.alertDaysBefore ?? sup?.alertDaysBefore ?? 7,
        defaultHandlingRuleId: data.defaultHandlingRuleId || null,
        customData: (data.customData ?? {}) as Prisma.InputJsonValue,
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
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Mã vạch sản phẩm đã tồn tại" },
        { status: 409 }
      );
    }
    console.error("POST /api/products/quick error:", error);
    return NextResponse.json(
      { error: "Không thể tạo sản phẩm" },
      { status: 500 }
    );
  }
}
