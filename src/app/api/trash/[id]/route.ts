import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.trashItem.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { error: "Mục thùng rác không tồn tại" },
        { status: 404 }
      );
    }
    console.error("DELETE /api/trash/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể xóa vĩnh viễn mục thùng rác" },
      { status: 500 }
    );
  }
}
