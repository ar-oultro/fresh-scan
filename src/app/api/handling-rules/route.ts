import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const ruleSchema = z.object({
  name: z.string().min(1, "Thiếu tên phương án"),
  supplierName: z.string().optional().nullable(),
  daysBeforeExpiry: z.coerce.number().int().min(0).default(7),
  color: z.string().default("#f59e0b"),
  description: z.string().optional().nullable(),
  isActive: z.boolean().optional().default(true),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    const items = await prisma.handlingRule.findMany({
      orderBy: [{ daysBeforeExpiry: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/handling-rules error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách phương án" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ruleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const { customData, ...rest } = parsed.data;
    const item = await prisma.handlingRule.create({
      data: {
        ...rest,
        supplierName: rest.supplierName?.trim() || null,
        description: rest.description?.trim() || null,
        customData: (customData ?? {}) as object,
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/handling-rules error:", error);
    return NextResponse.json({ error: "Không thể tạo phương án xử lý" }, { status: 500 });
  }
}
