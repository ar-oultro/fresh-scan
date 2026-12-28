import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const fieldSchema = z.object({
  scope: z.enum(["PRODUCT", "PENDING", "HANDLING_RULE", "SUPPLIER", "USER"]).default("PRODUCT"),
  label: z.string().min(1, "Thiếu tên cột"),
  fieldType: z.enum(["TEXT", "NUMBER", "DATE", "SELECT"]).default("TEXT"),
  options: z.array(z.string()).optional().nullable(),
  showOnScan: z.boolean().default(true),
  showInTable: z.boolean().default(true),
});

function toSlugKey(label: string) {
  return (
    label
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || `col_${Date.now()}`
  );
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope") || "PRODUCT";
    const items = await prisma.customField.findMany({
      where: { scope },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/custom-fields error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách cột động" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = fieldSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cột không hợp lệ" },
        { status: 400 }
      );
    }
    const key = toSlugKey(parsed.data.label);
    const count = await prisma.customField.count({ where: { scope: parsed.data.scope } });
    const item = await prisma.customField.create({
      data: {
        scope: parsed.data.scope,
        key,
        label: parsed.data.label.trim(),
        fieldType: parsed.data.fieldType,
        options: parsed.data.options ?? undefined,
        showOnScan: parsed.data.showOnScan,
        showInTable: parsed.data.showInTable,
        sortOrder: count,
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/custom-fields error:", error);
    return NextResponse.json({ error: "Không thể tạo cột mới (có thể trùng tên)" }, { status: 500 });
  }
}
