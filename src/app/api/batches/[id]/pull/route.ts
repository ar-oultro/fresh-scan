import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const pullSchema = z.object({
  quantity: z.coerce.number().int().min(1).optional(),
  handlingRuleId: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const parsed = pullSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Dữ liệu thu hàng không hợp lệ",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.batch.findUnique({
      where: { id },
      include: { product: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy lô hàng" },
        { status: 404 }
      );
    }

    const pullQty = Math.min(
      parsed.data.quantity ?? existing.quantity,
      existing.quantity
    );
    const remainingQty = Math.max(0, existing.quantity - pullQty);

    const result = await prisma.$transaction(async (tx) => {
      const updatedBatch = await tx.batch.update({
        where: { id },
        data: {
          quantity: remainingQty,
          status: remainingQty === 0 ? "PULLED" : "ACTIVE",
        },
      });

      const pendingItem = await tx.pendingItem.create({
        data: {
          productId: existing.productId,
          batchId: existing.id,
          handlingRuleId:
            parsed.data.handlingRuleId ??
            existing.handlingRuleId ??
            existing.product.defaultHandlingRuleId ??
            null,
          quantity: pullQty,
          expDate: existing.expDate,
          status: "PENDING",
          note: parsed.data.note?.trim() || null,
        },
      });

      const log = await tx.auditLog.create({
        data: {
          action: "BATCH_PULL",
          entityType: "BATCH",
          entityId: existing.id,
          summary: `Thu hàng ${existing.product.barcode}${existing.product.name ? ` (${existing.product.name})` : ""} SL ${pullQty}`,
          beforeData: {
            batchId: existing.id,
            quantity: existing.quantity,
            status: existing.status,
          },
          afterData: {
            pendingItemId: pendingItem.id,
            pulledQty: pullQty,
            pulledQuantity: pullQty,
          },
        },
      });

      return { updatedBatch, pendingItem, log };
    });

    return NextResponse.json(
      {
        batch: result.updatedBatch,
        pendingItem: result.pendingItem,
        auditLogId: result.log.id,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/batches/[id]/pull error:", error);
    return NextResponse.json(
      { error: "Không thể thực hiện thu hàng" },
      { status: 500 }
    );
  }
}
