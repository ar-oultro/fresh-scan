import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const optionalNullablePullDays = z.preprocess(
  (v) => (v === undefined ? undefined : v === null || v === "" ? null : v),
  z.coerce.number().int().min(0).nullable().optional()
);

const productSchema = z.object({
  barcode: z.string().trim().min(1, "Thiếu mã vạch"),
  internalCode: z.string().optional().nullable(),
  name: z.string().optional().nullable(),
  imageData: z.string().optional().nullable(),
  mapZoneIds: z.array(z.string()).optional().default([]),
  supplierId: z.string().optional().nullable(),
  supplierName: z.string().optional().nullable(),
  pullDaysBefore: optionalNullablePullDays,
  alertDaysBefore: z.coerce.number().int().min(0).default(7),
  defaultHandlingRuleId: z.string().optional().nullable(),
  customData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const hasActiveBatches = searchParams.get("hasActiveBatches") === "true";
    const supplierId = searchParams.get("supplierId")?.trim();
    const mapZoneId = searchParams.get("mapZoneId")?.trim();
    const ruleId = searchParams.get("ruleId")?.trim();

    const andConditions: Prisma.ProductWhereInput[] = [];

    if (q) {
      andConditions.push({
        OR: [
          { barcode: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { internalCode: { contains: q, mode: "insensitive" } },
          { supplierName: { contains: q, mode: "insensitive" } },
          { supplier: { name: { contains: q, mode: "insensitive" } } },
          { supplier: { code: { contains: q, mode: "insensitive" } } },
        ],
      });
    }

    if (hasActiveBatches) {
      andConditions.push({
        batches: {
          some: { status: "ACTIVE" },
        },
      });
    }

    if (supplierId) {
      andConditions.push({ supplierId });
    }

    if (mapZoneId) {
      andConditions.push({
        OR: [
          { mapZoneId },
          { mapZoneIds: { array_contains: [mapZoneId] } },
        ],
      });
    }

    if (ruleId) {
      andConditions.push({ defaultHandlingRuleId: ruleId });
    }

    const items = await prisma.product.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : undefined,
      include: {
        supplier: true,
        defaultHandlingRule: true,
        batches: {
          where: { status: "ACTIVE" },
          include: { handlingRule: true },
          orderBy: { expDate: "asc" },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách sản phẩm" },
      { status: 500 }
    );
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

    const cleanZones = Array.from(
      new Set(d.mapZoneIds.map((zId) => zId.trim()).filter(Boolean))
    );

    const item = await prisma.product.create({
      data: {
        barcode: d.barcode.trim(),
        internalCode: d.internalCode?.trim() || null,
        name: d.name?.trim() || null,
        imageData: d.imageData || null,
        mapZoneId: cleanZones[0] ?? null,
        mapZoneIds: cleanZones as Prisma.InputJsonValue,
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? (d.supplierName?.trim() || null),
        pullDaysBefore: d.pullDaysBefore ?? null,
        alertDaysBefore: d.alertDaysBefore ?? sup?.alertDaysBefore ?? 7,
        defaultHandlingRuleId: d.defaultHandlingRuleId || null,
        customData: (d.customData ?? {}) as Prisma.InputJsonValue,
      },
      include: {
        supplier: true,
        defaultHandlingRule: true,
        batches: {
          where: { status: "ACTIVE" },
          include: { handlingRule: true },
          orderBy: { expDate: "asc" },
        },
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Mã vạch sản phẩm đã tồn tại" },
        { status: 409 }
      );
    }
    console.error("POST /api/products error:", error);
    return NextResponse.json(
      { error: "Không thể tạo sản phẩm" },
      { status: 500 }
    );
  }
}
