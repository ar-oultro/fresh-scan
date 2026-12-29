import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const switchKeySchema = z.object({
  scope: z.string().min(1, "Thiếu scope"),
  fieldId: z.string().min(1, "Thiếu fieldId"),
});

export async function POST(req: Request) {
  try {
    const parsed = switchKeySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const { scope, fieldId } = parsed.data;

    const target = await prisma.customField.findUnique({
      where: { id: fieldId },
    });

    if (!target || target.scope !== scope) {
      return NextResponse.json(
        { error: "Không tìm thấy cột trong bảng này" },
        { status: 404 }
      );
    }

    const item = await prisma.$transaction(async (tx) => {
      await tx.customField.updateMany({
        where: { scope },
        data: { isKey: false },
      });

      return tx.customField.update({
        where: { id: fieldId },
        data: {
          isKey: true,
          showInTable: true,
          isRequired: true,
        },
      });
    });

    return NextResponse.json({ item });
  } catch (error) {
    console.error("POST /api/custom-fields/switch-key error:", error);
    return NextResponse.json(
      { error: "Không thể đổi cột Key" },
      { status: 500 }
    );
  }
}
