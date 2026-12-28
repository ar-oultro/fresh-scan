import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const batch = await prisma.batch.update({
      where: { id },
      data: {
        status: "SOLD_OUT",
        quantity: 0,
      },
    });

    return NextResponse.json({ batch });
  } catch (error) {
    console.error("PATCH /api/batches/[id]/sold-out error:", error);
    return NextResponse.json({ error: "Không thể cập nhật trạng thái bán hết" }, { status: 500 });
  }
}
