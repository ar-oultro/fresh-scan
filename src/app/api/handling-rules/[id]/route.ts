import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  supplierName: z.string().optional().nullable(),
  daysBeforeExpiry: z.coerce.number().int().min(0).optional(),
  color: z.string().optional(),
  description: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    const { customData, ...rest } = parsed.data;
    const item = await prisma.handlingRule.update({
      where: { id },
      data: {
        ...rest,
        ...(customData ? { customData: customData as object } : {}),
      },
    });
    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/handling-rules/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật phương án" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const rule = await prisma.handlingRule.findUnique({
      where: { id },
      include: {
        products: { select: { id: true } },
        batches: { select: { id: true } },
      },
    });
    if (!rule) {
      return NextResponse.json(
        { error: "Không tìm thấy phương án" },
        { status: 404 }
      );
    }

    const linkedProductIds = rule.products.map((p) => p.id);
    const linkedBatchIds = rule.batches.map((b) => b.id);

    const trash = await moveToTrash({
      entityType: "HANDLING_RULE",
      entityId: rule.id,
      title: rule.name,
      subtitle: `${linkedProductIds.length} sản phẩm • ${linkedBatchIds.length} lô hàng`,
      payload: {
        rule,
        linkedProductIds,
        linkedBatchIds,
      },
    });

    await prisma.handlingRule.delete({ where: { id } });
    return NextResponse.json({ ok: true, trashId: trash.id });
  } catch (error) {
    console.error("DELETE /api/handling-rules/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá phương án" }, { status: 500 });
  }
}
