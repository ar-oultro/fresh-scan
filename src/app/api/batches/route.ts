import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createBatchSchema = z.object({
  productId: z.string().min(1),
  mfgDate: z.string().optional().nullable(),
  expDate: z.string().min(1, "Vui lòng nhập HSD"),
  quantity: z.coerce.number().int().min(1, "Số lượng tối thiểu là 1"),
  handlingRuleId: z.string().optional().nullable(),
  mergeSameExp: z.boolean().optional(),
  mergeWithExisting: z.boolean().optional(),
  mergeBatchId: z.string().optional().nullable(),
});

function extractYmd(value: Date | string): string {
  if (typeof value === "string") {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (m) return m[1];
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return value.trim().slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu lô không hợp lệ" },
        { status: 400 }
      );
    }

    const {
      productId,
      mfgDate,
      expDate,
      quantity,
      handlingRuleId,
      mergeSameExp,
      mergeWithExisting,
      mergeBatchId,
    } = parsed.data;

    const shouldMerge = Boolean(mergeSameExp || mergeWithExisting);
    const targetYmd = extractYmd(expDate);
    const parsedExpDate = new Date(expDate);

    if (Number.isNaN(parsedExpDate.getTime())) {
      return NextResponse.json(
        { error: "Hạn sử dụng không hợp lệ" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, barcode: true, name: true },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Không tìm thấy sản phẩm" },
        { status: 404 }
      );
    }

    if (shouldMerge) {
      const activeBatches = await prisma.batch.findMany({
        where: { productId, status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
      });

      const matchedBatch =
        (mergeBatchId
          ? activeBatches.find((b) => b.id === mergeBatchId)
          : undefined) ??
        activeBatches.find((b) => extractYmd(b.expDate) === targetYmd);

      if (matchedBatch) {
        const result = await prisma.$transaction(async (tx) => {
          const nextQty = matchedBatch.quantity + quantity;
          const updatedBatch = await tx.batch.update({
            where: { id: matchedBatch.id },
            data: {
              quantity: nextQty,
              ...(handlingRuleId && !matchedBatch.handlingRuleId
                ? { handlingRuleId }
                : {}),
            },
            include: { handlingRule: true },
          });

          const log = await tx.auditLog.create({
            data: {
              action: "BATCH_MERGE",
              entityType: "BATCH",
              entityId: updatedBatch.id,
              summary: `Gộp +${quantity} vào lô ${product.barcode}${product.name ? ` (${product.name})` : ""} HSD ${targetYmd}`,
              beforeData: {
                batchId: matchedBatch.id,
                quantity: matchedBatch.quantity,
                expDate: matchedBatch.expDate.toISOString(),
              },
              afterData: {
                batchId: updatedBatch.id,
                addedQuantity: quantity,
                quantity: nextQty,
              },
            },
          });

          return { batch: updatedBatch, log };
        });

        return NextResponse.json({
          batch: result.batch,
          merged: true,
          auditLogId: result.log.id,
        });
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const batch = await tx.batch.create({
        data: {
          productId,
          mfgDate: mfgDate ? new Date(mfgDate) : null,
          expDate: parsedExpDate,
          quantity,
          handlingRuleId: handlingRuleId || null,
        },
        include: { handlingRule: true },
      });

      const log = await tx.auditLog.create({
        data: {
          action: "BATCH_CREATE",
          entityType: "BATCH",
          entityId: batch.id,
          summary: `Nhập lô mới ${product.barcode}${product.name ? ` (${product.name})` : ""} SL ${quantity}, HSD ${targetYmd}`,
          afterData: {
            batchId: batch.id,
            productId,
            quantity: batch.quantity,
            expDate: batch.expDate.toISOString(),
          },
        },
      });

      return { batch, log };
    });

    return NextResponse.json(
      { batch: result.batch, merged: false, auditLogId: result.log.id },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/batches error:", error);
    return NextResponse.json(
      { error: "Không thể thêm lô hàng" },
      { status: 500 }
    );
  }
}
