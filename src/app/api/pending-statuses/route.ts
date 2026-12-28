import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const DEFAULT_STATUSES = [
  { code: "PENDING", label: "Chờ xử lý", color: "#f59e0b", isResolved: false, sortOrder: 0 },
  { code: "IN_PROGRESS", label: "Đang xử lý", color: "#0284c7", isResolved: false, sortOrder: 1 },
  { code: "COMPLETED", label: "Đã hoàn tất", color: "#059669", isResolved: true, sortOrder: 2 },
  { code: "DISCARDED", label: "Đã huỷ", color: "#dc2626", isResolved: true, sortOrder: 3 },
];

const statusSchema = z.object({
  label: z.string().min(1, "Thiếu tên trạng thái"),
  color: z.string().default("#f59e0b"),
  isResolved: z.boolean().default(false),
});

function toCode(label: string) {
  return (
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || `ST_${Date.now()}`
  );
}

export async function GET() {
  try {
    let items = await prisma.pendingStatus.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    if (items.length === 0) {
      await prisma.pendingStatus.createMany({ data: DEFAULT_STATUSES, skipDuplicates: true });
      items = await prisma.pendingStatus.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    }
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/pending-statuses error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách trạng thái" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = statusSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const count = await prisma.pendingStatus.count();
    const item = await prisma.pendingStatus.create({
      data: {
        code: toCode(parsed.data.label),
        label: parsed.data.label.trim(),
        color: parsed.data.color,
        isResolved: parsed.data.isResolved,
        sortOrder: count,
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/pending-statuses error:", error);
    return NextResponse.json({ error: "Không thể tạo trạng thái (có thể bị trùng tên)" }, { status: 500 });
  }
}
