import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const updateUserSchema = z.object({
  fullName: z.string().min(1).optional(),
  roleLabel: z.string().optional(),
  isAdmin: z.boolean().optional(),
  isActive: z.boolean().optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updateUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu không hợp lệ" }, { status: 400 });
    }
    const { permissions, customData, ...rest } = parsed.data;
    const item = await prisma.user.update({
      where: { id },
      data: {
        ...rest,
        ...(permissions ? { permissions: permissions as object } : {}),
        ...(customData ? { customData: customData as object } : {}),
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        roleLabel: true,
        isAdmin: true,
        isActive: true,
        permissions: true,
        customData: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/users/[id] error:", error);
    return NextResponse.json({ error: "Không thể cập nhật tài khoản" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/users/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá tài khoản" }, { status: 500 });
  }
}
