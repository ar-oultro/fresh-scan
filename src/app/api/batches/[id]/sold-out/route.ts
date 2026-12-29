import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await prisma.batch.findUnique({
      where: { id },
      include: { product: { select: { barcode: true, name: true } } },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy lô hàng" },
        { status: 404 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const batch = await tx.batch.update({
        where: { id },
        data: {
          status: "SOLD_OUT",
          quantity: 0,
        },
      });

      const log = await tx.auditLog.create({
        data: {
          action: "BATCH_SOLD_OUT",
          entityType: "BATCH",
          entityId: existing.id,
          summary: `Báo bán hết lô ${existing.product.barcode}${existing.product.name ? ` (${existing.product.name})` : ""} (SL trước: ${existing.quantity})`,
          beforeData: {
            status: existing.status,
            quantity: existing.quantity,
          },
          afterData: {
            status: "SOLD_OUT",
            quantity: 0,
          },
        },
      });

      return { batch, log };
    });

    return NextResponse.json({
      batch: result.batch,
      auditLogId: result.log.id,
    });
  } catch (error) {
    console.error("PATCH /api/batches/[id]/sold-out error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật trạng thái bán hết" },
      { status: 500 }
    );
  }
}
