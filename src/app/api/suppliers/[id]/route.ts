import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const updateSchema = z.object({
  code: z.string().optional().nullable(),
  name: z.string().trim().min(1, "Tên NCC không được để trống").optional(),
  phone: z.string().optional().nullable(),
  supportsReturn: z.boolean().optional(),
  pullDaysBefore: z.coerce.number().int().min(0).optional(),
  alertDaysBefore: z.coerce.number().int().min(0).optional(),
  note: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const { code, name, phone, note, customData, ...rest } = parsed.data;

    const item = await prisma.supplier.update({
      where: { id },
      data: {
        ...rest,
        ...(code !== undefined ? { code: code?.trim() || null } : {}),
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(phone !== undefined ? { phone: phone?.trim() || null } : {}),
        ...(note !== undefined ? { note: note?.trim() || null } : {}),
        ...(customData !== undefined
          ? { customData: customData as Prisma.InputJsonValue }
          : {}),
      },
      include: { _count: { select: { products: true } } },
    });

    return NextResponse.json({ item });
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
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { error: "Không tìm thấy nhà cung cấp" },
        { status: 404 }
      );
    }
    console.error("PATCH /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật NCC" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supplier = await prisma.supplier.findUnique({
      where: { id },
      include: { products: { select: { id: true } } },
    });
    if (!supplier) {
      return NextResponse.json(
        { error: "Không tìm thấy nhà cung cấp" },
        { status: 404 }
      );
    }

    const trash = await moveToTrash({
      entityType: "SUPPLIER",
      entityId: supplier.id,
      title: supplier.code
        ? `${supplier.code} — ${supplier.name}`
        : supplier.name,
      subtitle: `Đang liên kết ${supplier.products.length} sản phẩm`,
      payload: {
        supplier,
        linkedProductIds: supplier.products.map((p) => p.id),
      },
    });

    await prisma.supplier.delete({ where: { id } });
    return NextResponse.json({ ok: true, trashId: trash.id });
  } catch (error) {
    console.error("DELETE /api/suppliers/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá NCC" }, { status: 500 });
  }
}
