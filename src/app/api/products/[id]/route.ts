import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const optionalNullablePullDays = z.preprocess(
  (v) => (v === undefined ? undefined : v === null || v === "" ? null : v),
  z.coerce.number().int().min(0).nullable().optional()
);

const updateProductSchema = z.object({
  barcode: z.string().trim().min(1).optional(),
  internalCode: z.string().optional().nullable(),
  name: z.string().optional().nullable(),
  imageData: z.string().optional().nullable(),
  mapZoneIds: z.array(z.string()).optional(),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  pullDaysBefore: optionalNullablePullDays,
  alertDaysBefore: z.coerce.number().int().min(0).optional(),
  defaultHandlingRuleId: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updateProductSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const {
      customData,
      supplierId,
      supplierName,
      name,
      internalCode,
      imageData,
      mapZoneIds,
      defaultHandlingRuleId,
      barcode,
      pullDaysBefore,
      alertDaysBefore,
    } = parsed.data;

    const sup =
      supplierId !== undefined
        ? supplierId
          ? await prisma.supplier.findUnique({ where: { id: supplierId } })
          : null
        : undefined;

    const cleanZones =
      mapZoneIds !== undefined
        ? Array.from(new Set(mapZoneIds.map((zId) => zId.trim()).filter(Boolean)))
        : undefined;

    const item = await prisma.product.update({
      where: { id },
      data: {
        ...(barcode !== undefined ? { barcode: barcode.trim() } : {}),
        ...(internalCode !== undefined
          ? { internalCode: internalCode?.trim() || null }
          : {}),
        ...(name !== undefined ? { name: name?.trim() || null } : {}),
        ...(imageData !== undefined ? { imageData: imageData || null } : {}),
        ...(cleanZones !== undefined
          ? {
              mapZoneIds: cleanZones as Prisma.InputJsonValue,
              mapZoneId: cleanZones[0] ?? null,
            }
          : {}),
        ...(pullDaysBefore !== undefined ? { pullDaysBefore } : {}),
        ...(alertDaysBefore !== undefined ? { alertDaysBefore } : {}),
        ...(defaultHandlingRuleId !== undefined
          ? { defaultHandlingRuleId: defaultHandlingRuleId || null }
          : {}),
        ...(supplierId !== undefined
          ? {
              supplierId: sup?.id ?? null,
              supplierName: sup ? sup.name : supplierName?.trim() || null,
            }
          : supplierName !== undefined
            ? { supplierName: supplierName?.trim() || null }
            : {}),
        ...(customData !== undefined
          ? { customData: customData as Prisma.InputJsonValue }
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
    return NextResponse.json({ item });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Mã vạch đã tồn tại ở sản phẩm khác" },
        { status: 409 }
      );
    }
    console.error("PATCH /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật sản phẩm" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.product.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/products/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể xoá sản phẩm" },
      { status: 500 }
    );
  }
}
