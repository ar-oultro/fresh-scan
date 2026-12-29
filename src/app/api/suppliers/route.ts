import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const supplierSchema = z.object({
  code: z.string().optional().nullable(),
  name: z.string().trim().min(1, "Thiếu tên nhà cung cấp"),
  phone: z.string().optional().nullable(),
  supportsReturn: z.boolean().default(true),
  pullDaysBefore: z.coerce.number().int().min(0).default(1),
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();

    const items = await prisma.supplier.findMany({
      where: q
        ? {
            OR: [
              { code: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined,
      include: { _count: { select: { products: true } } },
      orderBy: [{ code: "asc" }, { name: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/suppliers error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách NCC" },
      { status: 500 }
    );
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
    const cleanCode = d.code?.trim() || null;

    const item = await prisma.supplier.create({
      data: {
        code: cleanCode,
        name: d.name.trim(),
        phone: d.phone?.trim() || null,
        supportsReturn: d.supportsReturn,
        pullDaysBefore: d.pullDaysBefore,
        alertDaysBefore: d.alertDaysBefore,
        note: d.note?.trim() || null,
        customData: (d.customData ?? {}) as Prisma.InputJsonValue,
      },
      include: { _count: { select: { products: true } } },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Mã nhà cung cấp đã tồn tại trong hệ thống" },
        { status: 409 }
      );
    }
    console.error("POST /api/suppliers error:", error);
    return NextResponse.json(
      { error: "Không thể tạo nhà cung cấp" },
      { status: 500 }
    );
  }
}
