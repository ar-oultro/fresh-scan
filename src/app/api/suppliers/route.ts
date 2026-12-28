import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const supplierSchema = z.object({
  name: z.string().min(1, "Thiếu tên nhà cung cấp"),
  phone: z.string().optional().nullable(),
  supportsReturn: z.boolean().default(true),
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    const items = await prisma.supplier.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/suppliers error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách NCC" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = supplierSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu NCC không hợp lệ" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const item = await prisma.supplier.create({
      data: {
        name: d.name.trim(),
        phone: d.phone?.trim() || null,
        supportsReturn: d.supportsReturn,
        alertDaysBefore: d.alertDaysBefore,
        note: d.note?.trim() || null,
        customData: (d.customData ?? {}) as object,
      },
      include: { _count: { select: { products: true } } },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/suppliers error:", error);
    return NextResponse.json(
      { error: "Không thể tạo NCC (có thể tên NCC đã tồn tại)" },
      { status: 500 }
    );
  }
}
