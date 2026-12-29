import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const updateSchema = z.object({
  label: z.string().min(1).optional(),
  color: z.string().optional(),
  isResolved: z.boolean().optional(),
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
    const item = await prisma.pendingStatus.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/pending-statuses/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật trạng thái" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const status = await prisma.pendingStatus.findUnique({ where: { id } });
    if (!status) {
      return NextResponse.json(
        { error: "Không tìm thấy trạng thái" },
        { status: 404 }
      );
    }

    const trash = await moveToTrash({
      entityType: "PENDING_STATUS",
      entityId: status.id,
      title: status.label,
      subtitle: `Mã ${status.code}${status.isResolved ? " • Đã xử lý" : ""}`,
      payload: { status },
    });

    await prisma.pendingStatus.delete({ where: { id } });
    return NextResponse.json({ ok: true, trashId: trash.id });
  } catch (error) {
    console.error("DELETE /api/pending-statuses/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá trạng thái" }, { status: 500 });
  }
}
