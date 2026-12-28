import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const updateSchema = z.object({
  label: z.string().min(1).optional(),
  fieldType: z.enum(["TEXT", "NUMBER", "DATE", "SELECT"]).optional(),
  showOnScan: z.boolean().optional(),
  showInTable: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    const item = await prisma.customField.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/custom-fields/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật cột" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.customField.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/custom-fields/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá cột" }, { status: 500 });
  }
}
