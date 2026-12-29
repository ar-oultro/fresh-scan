import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ barcode: string }> }
) {
  try {
    const { barcode } = await params;
    const cleanBarcode = decodeURIComponent(barcode).trim();

    if (!cleanBarcode) {
      return NextResponse.json(
        { error: "Mã vạch không hợp lệ" },
        { status: 400 }
      );
    }

    const [rawProduct, customFields, handlingRules, suppliers] = await Promise.all([
      prisma.product.findUnique({
        where: { barcode: cleanBarcode },
        include: {
          supplier: true,
          defaultHandlingRule: true,
          batches: {
            where: { status: "ACTIVE" },
            include: { handlingRule: true },
            orderBy: { expDate: "asc" },
          },
        },
      }),
      prisma.customField.findMany({
        where: { scope: "PRODUCT", showOnScan: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.handlingRule.findMany({
        where: { isActive: true },
        orderBy: { daysBeforeExpiry: "asc" },
      }),
      prisma.supplier.findMany({
        orderBy: [{ code: "asc" }, { name: "asc" }],
      }),
    ]);

    const product = rawProduct
      ? {
          ...rawProduct,
          imageData: rawProduct.imageData ?? null,
          mapZoneIds: Array.isArray(rawProduct.mapZoneIds)
            ? rawProduct.mapZoneIds.map(String).filter(Boolean)
            : rawProduct.mapZoneId
              ? [rawProduct.mapZoneId]
              : [],
        }
      : null;

    return NextResponse.json({
      found: Boolean(product),
      barcode: cleanBarcode,
      product,
      customFields,
      handlingRules,
      suppliers,
    });
  } catch (error) {
    console.error("GET /api/scan/[barcode] error:", error);
    return NextResponse.json(
      { error: "Không thể tra cứu mã vạch." },
      { status: 500 }
    );
  }
}
