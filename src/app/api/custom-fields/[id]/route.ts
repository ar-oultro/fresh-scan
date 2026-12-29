import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const VALID_FIELD_TYPES = [
  "TEXT",
  "LONG_TEXT",
  "RICH_TEXT",
  "NUMBER",
  "DATE",
  "DATETIME",
  "MFG_DURATION",
  "SELECT",
  "MULTI_SELECT",
  "BOOLEAN",
  "IMAGE",
  "MAP_ZONES",
  "CURRENCY",
  "PHONE",
  "BARCODE",
] as const;

const updateSchema = z.object({
  label: z.string().trim().min(1, "Tên cột không được để trống").optional(),
  fieldType: z.enum(VALID_FIELD_TYPES).optional(),
  options: z.unknown().optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional(),
  defaultValue: z.string().optional().nullable(),
  isRequired: z.boolean().optional(),
  showOnScan: z.boolean().optional(),
  showInTable: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.customField.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy cột" }, { status: 404 });
    }

    const {
      label,
      fieldType,
      options,
      config,
      defaultValue,
      isRequired,
      showOnScan,
      showInTable,
      sortOrder,
    } = parsed.data;

    if (
      existing.isSystem &&
      fieldType !== undefined &&
      fieldType !== existing.fieldType
    ) {
      return NextResponse.json(
        { error: "Không thể đổi kiểu dữ liệu của cột hệ thống" },
        { status: 400 }
      );
    }

    const data: Prisma.CustomFieldUpdateInput = {
      ...(label !== undefined ? { label } : {}),
      ...(!existing.isSystem && fieldType !== undefined ? { fieldType } : {}),
      ...(options !== undefined
        ? {
            options:
              options === null
                ? Prisma.DbNull
                : (options as Prisma.InputJsonValue),
          }
        : {}),
      ...(config !== undefined ? { config: config as Prisma.InputJsonValue } : {}),
      ...(defaultValue !== undefined ? { defaultValue } : {}),
      ...(isRequired !== undefined ? { isRequired } : {}),
      ...(showOnScan !== undefined ? { showOnScan } : {}),
      ...(showInTable !== undefined ? { showInTable } : {}),
      ...(sortOrder !== undefined ? { sortOrder } : {}),
    };

    const item = await prisma.customField.update({
      where: { id },
      data,
    });

    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/custom-fields/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật cột" },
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
    const existing = await prisma.customField.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy cột" }, { status: 404 });
    }

    if (existing.isKey || existing.isSystem) {
      return NextResponse.json(
        { error: "Không thể xóa cột Key chính hoặc cột hệ thống (chỉ có thể ẩn đi)" },
        { status: 400 }
      );
    }

    const trash = await moveToTrash({
      entityType: "CUSTOM_FIELD",
      entityId: existing.id,
      title: existing.label,
      subtitle: `Bảng ${existing.scope} • Kiểu ${existing.fieldType}`,
      payload: { field: existing },
    });

    await prisma.customField.delete({ where: { id } });
    return NextResponse.json({ ok: true, trashId: trash.id });
  } catch (error) {
    console.error("DELETE /api/custom-fields/[id] error:", error);
    return NextResponse.json({ error: "Không thể xoá cột" }, { status: 500 });
  }
}
