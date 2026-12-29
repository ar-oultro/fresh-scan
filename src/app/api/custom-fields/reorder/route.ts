import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const reorderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Danh sách cột không hợp lệ"),
});

export async function POST(req: Request) {
  try {
    const parsed = reorderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu sắp xếp không hợp lệ" },
        { status: 400 }
      );
    }

    const { ids } = parsed.data;

    await prisma.$transaction(
      ids.map((id, index) =>
        prisma.customField.update({
          where: { id },
          data: { sortOrder: index },
        })
      )
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/custom-fields/reorder error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật thứ tự cột" },
      { status: 500 }
    );
  }
}
