import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createBatchSchema = z.object({
  productId: z.string().min(1),
  mfgDate: z.string().optional().nullable(),
  expDate: z.string().min(1, "Vui lòng nhập HSD"),
  quantity: z.coerce.number().int().min(1, "Số lượng tối thiểu là 1"),
  handlingRuleId: z.string().optional().nullable(),
});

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

    const { productId, mfgDate, expDate, quantity, handlingRuleId } = parsed.data;
    const batch = await prisma.batch.create({
      data: {
        productId,
        mfgDate: mfgDate ? new Date(mfgDate) : null,
        expDate: new Date(expDate),
        quantity,
        handlingRuleId: handlingRuleId || null,
      },
      include: { handlingRule: true },
    });

    return NextResponse.json({ batch }, { status: 201 });
  } catch (error) {
    console.error("POST /api/batches error:", error);
    return NextResponse.json({ error: "Không thể thêm lô hàng" }, { status: 500 });
  }
}
