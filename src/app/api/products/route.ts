import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const productSchema = z.object({
  barcode: z.string().min(1, "Thiếu mã vạch"),
  internalCode: z.string().optional().nullable(),
  name: z.string().min(1, "Thiếu tên sản phẩm"),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  defaultHandlingRuleId: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();

    const items = await prisma.product.findMany({
      where: q
        ? {
            OR: [
              { barcode: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { internalCode: { contains: q, mode: "insensitive" } },
              { supplierName: { contains: q, mode: "insensitive" } },
              { supplier: { name: { contains: q, mode: "insensitive" } } },
            ],
          }
        : undefined,
      include: {
        supplier: true,
        defaultHandlingRule: true,
        batches: {
          where: { status: "ACTIVE" },
          orderBy: { expDate: "asc" },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách sản phẩm" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const parsed = productSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ" },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const sup = d.supplierId
      ? await prisma.supplier.findUnique({ where: { id: d.supplierId } })
      : null;

    const item = await prisma.product.create({
      data: {
        barcode: d.barcode.trim(),
        internalCode: d.internalCode?.trim() || null,
        name: d.name.trim(),
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? (d.supplierName?.trim() || null),
        alertDaysBefore: d.alertDaysBefore ?? sup?.alertDaysBefore ?? 7,
        defaultHandlingRuleId: d.defaultHandlingRuleId || null,
        customData: (d.customData ?? {}) as object,
      },
      include: { supplier: true, defaultHandlingRule: true, batches: true },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Không thể tạo sản phẩm (mã vạch có thể bị trùng)" },
      { status: 500 }
    );
  }
}
