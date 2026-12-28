import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const updatePendingSchema = z.object({
  handlingRuleId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).optional(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "DISCARDED"]).optional(),
  note: z.string().optional().nullable(),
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
    const isResolved =
      parsed.data.status === "COMPLETED" || parsed.data.status === "DISCARDED";

    const item = await prisma.pendingItem.update({
      where: { id },
      data: {
        ...parsed.data,
        ...(parsed.data.status ? { resolvedAt: isResolved ? new Date() : null } : {}),
      },
      include: {
        product: { select: { id: true, barcode: true, name: true, internalCode: true } },
        handlingRule: true,
      },
    });
    return NextResponse.json({ item });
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
    await prisma.pendingItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/pending/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá mục chờ xử lý" }, { status: 500 });
  }
}
