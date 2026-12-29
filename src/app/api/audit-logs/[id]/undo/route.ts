import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type JsonRecord = Record<string, unknown>;

function asRecord(val: unknown): JsonRecord {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as JsonRecord;
  }
  return {};
}

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const log = await prisma.auditLog.findUnique({ where: { id } });

    if (!log) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi nhật ký" },
        { status: 404 }
      );
    }

    if (log.undone) {
      return NextResponse.json(
        { error: "Thao tác này đã được hoàn tác trước đó" },
        { status: 400 }
      );
    }

    const beforeData = asRecord(log.beforeData);
    const afterData = asRecord(log.afterData);

    const result = await prisma.$transaction(async (tx) => {
      const freshLog = await tx.auditLog.findUnique({ where: { id } });
      if (!freshLog || freshLog.undone) {
        return { error: "Thao tác này đã được hoàn tác trước đó", status: 400 as const };
      }

      if (freshLog.action === "BATCH_SOLD_OUT") {
        const batchId =
          freshLog.entityId ||
          (typeof beforeData.id === "string" ? beforeData.id : null) ||
          (typeof beforeData.batchId === "string" ? beforeData.batchId : null);

        if (!batchId) {
          return { error: "Thiếu mã lô hàng để hoàn tác", status: 400 as const };
        }

        const batch = await tx.batch.findUnique({ where: { id: batchId } });
        if (!batch) {
          return { error: "Lô hàng không còn tồn tại", status: 404 as const };
        }

        const restoredQty =
          typeof beforeData.quantity === "number"
            ? beforeData.quantity
            : Number(beforeData.quantity ?? 1);

        await tx.batch.update({
          where: { id: batchId },
          data: {
            status: "ACTIVE",
            quantity: Number.isFinite(restoredQty) && restoredQty >= 0 ? restoredQty : 1,
          },
        });
      } else if (freshLog.action === "BATCH_PULL") {
        const batchId =
          freshLog.entityId ||
          (typeof beforeData.batchId === "string" ? beforeData.batchId : null) ||
          (typeof beforeData.id === "string" ? beforeData.id : null);

        const pendingItemId =
          typeof afterData.pendingItemId === "string"
            ? afterData.pendingItemId
            : typeof afterData.id === "string"
              ? afterData.id
              : null;

        let pulledQty =
          typeof afterData.pulledQuantity === "number"
            ? afterData.pulledQuantity
            : typeof afterData.quantity === "number"
              ? afterData.quantity
              : 0;

        if (pendingItemId) {
          const pending = await tx.pendingItem.findUnique({
            where: { id: pendingItemId },
          });
          if (pending) {
            if (pulledQty <= 0) {
              pulledQty = pending.quantity;
            }
            await tx.pendingItem.delete({ where: { id: pendingItemId } });
          }
        }

        if (batchId) {
          const batch = await tx.batch.findUnique({ where: { id: batchId } });
          if (batch) {
            const nextQty =
              pulledQty > 0
                ? batch.quantity + pulledQty
                : typeof beforeData.quantity === "number"
                  ? beforeData.quantity
                  : batch.quantity;

            await tx.batch.update({
              where: { id: batchId },
              data: {
                quantity: nextQty,
                status: nextQty > 0 ? "ACTIVE" : batch.status,
              },
            });
          }
        }
      } else if (freshLog.action === "PENDING_UPDATE") {
        const pendingId =
          freshLog.entityId ||
          (typeof beforeData.id === "string" ? beforeData.id : null);

        if (!pendingId) {
          return { error: "Thiếu mã hàng chờ để hoàn tác", status: 400 as const };
        }

        const pending = await tx.pendingItem.findUnique({
          where: { id: pendingId },
        });
        if (!pending) {
          return { error: "Mục hàng chờ không còn tồn tại", status: 404 as const };
        }

        const resolvedAtRaw = beforeData.resolvedAt;
        const resolvedAt =
          resolvedAtRaw === null
            ? null
            : typeof resolvedAtRaw === "string" && resolvedAtRaw.length > 0
              ? new Date(resolvedAtRaw)
              : undefined;

        await tx.pendingItem.update({
          where: { id: pendingId },
          data: {
            ...(typeof beforeData.status === "string"
              ? { status: beforeData.status }
              : {}),
            ...(beforeData.note !== undefined
              ? { note: (beforeData.note as string | null) ?? null }
              : {}),
            ...(resolvedAt !== undefined ? { resolvedAt } : {}),
          },
        });
      } else {
        return {
          error: `Chưa hỗ trợ hoàn tác cho thao tác "${freshLog.action}"`,
          status: 400 as const,
        };
      }

      await tx.auditLog.update({
        where: { id },
        data: { undone: true },
      });

      return { ok: true as const };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/audit-logs/[id]/undo error:", error);
    return NextResponse.json(
      { error: "Không thể hoàn tác thao tác" },
      { status: 500 }
    );
  }
}
