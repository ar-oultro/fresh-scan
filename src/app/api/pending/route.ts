import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const createPendingSchema = z.object({
  productId: z.string().min(1, "Vui lòng chọn sản phẩm"),
  handlingRuleId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1),
  expDate: z.string().min(1, "Thiếu HSD"),
  status: z.string().min(1).default("PENDING"),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");

    const items = await prisma.pendingItem.findMany({
      where: status && status !== "ALL" ? { status } : undefined,
      include: {
        product: {
          select: {
            id: true,
            barcode: true,
            name: true,
            internalCode: true,
            alertDaysBefore: true,
            supplier: true,
          },
        },
        handlingRule: true,
      },
      orderBy: [{ expDate: "asc" }, { pulledAt: "desc" }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/pending error:", error);
    return NextResponse.json({ error: "Không thể tải hàng chờ xử lý" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = createPendingSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const item = await prisma.pendingItem.create({
      data: {
        productId: parsed.data.productId,
        handlingRuleId: parsed.data.handlingRuleId || null,
        quantity: parsed.data.quantity,
        expDate: new Date(parsed.data.expDate),
        status: parsed.data.status,
        note: parsed.data.note?.trim() || null,
        customData: (parsed.data.customData ?? {}) as object,
      },
      include: {
        product: {
          select: {
            id: true,
            barcode: true,
            name: true,
            internalCode: true,
            alertDaysBefore: true,
            supplier: true,
          },
        },
        handlingRule: true,
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/pending error:", error);
    return NextResponse.json({ error: "Không thể thêm hàng chờ xử lý" }, { status: 500 });
  }
}
