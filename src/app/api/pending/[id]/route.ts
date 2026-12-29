import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const updatePendingSchema = z.object({
  handlingRuleId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).optional(),
  expDate: z.string().optional(),
  status: z.string().min(1).optional(),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updatePendingSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }

    const existing = await prisma.pendingItem.findUnique({
      where: { id },
      include: {
        product: {
          select: {
            id: true,
            barcode: true,
            name: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy mục chờ xử lý" },
        { status: 404 }
      );
    }

    const { customData, expDate, ...rest } = parsed.data;
    const statusRow = rest.status
      ? await prisma.pendingStatus.findUnique({ where: { code: rest.status } })
      : null;

    const beforeData = {
      status: existing.status,
      note: existing.note,
      resolvedAt: existing.resolvedAt ? existing.resolvedAt.toISOString() : null,
    };

    const { item, log } = await prisma.$transaction(async (tx) => {
      const updated = await tx.pendingItem.update({
        where: { id },
        data: {
          ...rest,
          ...(expDate ? { expDate: new Date(expDate) } : {}),
          ...(rest.status ? { resolvedAt: statusRow?.isResolved ? new Date() : null } : {}),
          ...(customData ? { customData: customData as object } : {}),
        },
        include: {
          product: {
            select: {
              id: true,
              barcode: true,
              name: true,
              internalCode: true,
              imageData: true,
              mapZoneId: true,
              mapZoneIds: true,
              alertDaysBefore: true,
              supplier: true,
            },
          },
          handlingRule: true,
        },
      });

      const afterData = {
        status: updated.status,
        note: updated.note,
        resolvedAt: updated.resolvedAt ? updated.resolvedAt.toISOString() : null,
      };

      const productLabel = existing.product.name?.trim()
        ? `${existing.product.barcode} (${existing.product.name})`
        : existing.product.barcode;
      const statusLabel = statusRow?.label ?? updated.status;

      const auditLog = await tx.auditLog.create({
        data: {
          action: "PENDING_UPDATE",
          entityType: "PENDING",
          entityId: id,
          summary: `Cập nhật hàng chờ ${productLabel}: ${existing.status} → ${statusLabel}`,
          beforeData,
          afterData,
        },
      });

      return { item: updated, log: auditLog };
    });

    return NextResponse.json({ item, auditLogId: log.id });
  } catch (error) {
    console.error("PATCH /api/pending/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật mục chờ xử lý" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const pendingItem = await prisma.pendingItem.findUnique({
      where: { id },
      include: {
        product: { select: { barcode: true, name: true } },
      },
    });
    if (!pendingItem) {
      return NextResponse.json(
        { error: "Không tìm thấy mục chờ xử lý" },
        { status: 404 }
      );
    }

    const title = pendingItem.product.name
      ? `${pendingItem.product.barcode} — ${pendingItem.product.name}`
      : pendingItem.product.barcode;
    const expStr = pendingItem.expDate.toISOString().slice(0, 10);

    const trash = await moveToTrash({
      entityType: "PENDING_ITEM",
      entityId: pendingItem.id,
      title,
      subtitle: `SL ${pendingItem.quantity} • HSD ${expStr} • ${pendingItem.status}`,
      payload: { pendingItem },
    });

    await prisma.pendingItem.delete({ where: { id } });
    return NextResponse.json({ ok: true, trashId: trash.id });
  } catch (error) {
    console.error("DELETE /api/pending/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá mục chờ xử lý" }, { status: 500 });
  }
}
