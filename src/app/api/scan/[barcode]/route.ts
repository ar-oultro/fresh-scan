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
      return NextResponse.json({ error: "Mã vạch không hợp lệ" }, { status: 400 });
    }

    const [product, customFields, handlingRules] = await Promise.all([
      prisma.product.findUnique({
        where: { barcode: cleanBarcode },
        include: {
          defaultHandlingRule: true,
          batches: {
            where: { status: "ACTIVE" },
            include: { handlingRule: true },
            orderBy: { expDate: "asc" }, // FEFO: HSD gần nhất lên đầu
          },
        },
      }),
      prisma.customField.findMany({
        where: { showOnScan: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.handlingRule.findMany({
        where: { isActive: true },
        orderBy: { daysBeforeExpiry: "asc" },
      }),
    ]);

    return NextResponse.json({
      found: Boolean(product),
      barcode: cleanBarcode,
      product,
      customFields,
      handlingRules,
    });
  } catch (error) {
    console.error("GET /api/scan/[barcode] error:", error);
    return NextResponse.json(
      { error: "Không thể tra cứu mã vạch. Hãy kiểm tra kết nối Database (.env)." },
      { status: 500 }
    );
  }
}
