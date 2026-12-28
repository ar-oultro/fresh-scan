import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DEFAULT_STAFF_PERMISSIONS } from "@/lib/permissions";

const createUserSchema = z.object({
  username: z.string().min(2, "Tên đăng nhập tối thiểu 2 ký tự"),
  fullName: z.string().min(1, "Thiếu họ tên"),
  password: z.string().min(1, "Thiếu mật khẩu").default("123456"),
  roleLabel: z.string().default("Nhân viên"),
  isAdmin: z.boolean().default(false),
  isActive: z.boolean().default(true),
  permissions: z.record(z.string(), z.boolean()).optional(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    const items = await prisma.user.findMany({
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
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/users error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách tài khoản" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = createUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const item = await prisma.user.create({
      data: {
        username: d.username.trim().toLowerCase(),
        fullName: d.fullName.trim(),
        passwordHash: d.password,
        roleLabel: d.roleLabel.trim(),
        isAdmin: d.isAdmin,
        isActive: d.isActive,
        permissions: (d.permissions ?? DEFAULT_STAFF_PERMISSIONS) as object,
        customData: (d.customData ?? {}) as object,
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
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/users error:", error);
    return NextResponse.json(
      { error: "Không thể tạo tài khoản (tên đăng nhập có thể đã tồn tại)" },
      { status: 500 }
    );
  }
}
