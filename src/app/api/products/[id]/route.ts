import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const updateProductSchema = z.object({
  barcode: z.string().min(1).optional(),
  internalCode: z.string().optional().nullable(),
  name: z.string().min(1).optional(),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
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
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    const { customData, supplierId, ...rest } = parsed.data;
    const sup =
      supplierId !== undefined
        ? supplierId
          ? await prisma.supplier.findUnique({ where: { id: supplierId } })
          : null
        : undefined;

    const item = await prisma.product.update({
      where: { id },
      data: {
        ...rest,
        ...(supplierId !== undefined
          ? {
              supplierId: sup?.id ?? null,
              ...(sup ? { supplierName: sup.name } : {}),
            }
          : {}),
        ...(customData ? { customData: customData as object } : {}),
      },
      include: {
        supplier: true,
        defaultHandlingRule: true,
        batches: { where: { status: "ACTIVE" }, orderBy: { expDate: "asc" } },
      },
    });
    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/products/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật sản phẩm" }, { status: 500 });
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
    return NextResponse.json({ error: "Không thể xoá sản phẩm" }, { status: 500 });
  }
}
