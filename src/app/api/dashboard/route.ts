import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { daysUntilExpiry } from "@/lib/utils";

export async function GET() {
  try {
    const [activeBatches, pendingItems, notifications, unreadCount] =
      await Promise.all([
        prisma.batch.findMany({
          where: { status: "ACTIVE" },
          include: {
            product: { include: { defaultHandlingRule: true } },
            handlingRule: true,
          },
          orderBy: { expDate: "asc" },
          take: 100,
        }),
        prisma.pendingItem.findMany({
          include: {
            product: { select: { id: true, barcode: true, name: true } },
            handlingRule: true,
          },
          orderBy: { pulledAt: "desc" },
          take: 200,
        }),
        prisma.notificationLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
        prisma.notificationLog.count({ where: { isRead: false } }),
      ]);

    // 1. Danh sách sắp xếp theo HSD gần nhất (FEFO)
    const nearestBatches = activeBatches.slice(0, 25).map((b) => {
      const rule = b.handlingRule ?? b.product.defaultHandlingRule;
      const daysLeft = daysUntilExpiry(b.expDate);
      return {
        id: b.id,
        barcode: b.product.barcode,
        productName: b.product.name,
        internalCode: b.product.internalCode,
        expDate: b.expDate,
        daysLeft,
        alertDaysBefore: b.product.alertDaysBefore,
        quantity: b.quantity,
        ruleName: rule?.name ?? "Chưa gán",
        ruleColor: rule?.color ?? "#64748b",
      };
    });

    // 2. Tổng hợp số lượng SP cần xử lý theo từng phương án (gồm lô cận date + hàng chờ xử lý)
    const ruleMap = new Map<
      string,
      { name: string; color: string; itemCount: number; totalQty: number }
    >();

    const addRuleStat = (name: string, color: string, qty: number) => {
      const cur = ruleMap.get(name) ?? { name, color, itemCount: 0, totalQty: 0 };
      cur.itemCount += 1;
      cur.totalQty += qty;
      ruleMap.set(name, cur);
    };

    for (const b of activeBatches) {
      const daysLeft = daysUntilExpiry(b.expDate);
      if (daysLeft <= b.product.alertDaysBefore) {
        const rule = b.handlingRule ?? b.product.defaultHandlingRule;
        addRuleStat(rule?.name ?? "Chưa gán phương án", rule?.color ?? "#64748b", b.quantity);
      }
    }

    for (const p of pendingItems) {
      if (p.status === "PENDING" || p.status === "IN_PROGRESS") {
        addRuleStat(
          p.handlingRule?.name ?? "Chưa gán phương án",
          p.handlingRule?.color ?? "#64748b",
          p.quantity
        );
      }
    }

    const byHandlingRule = Array.from(ruleMap.values()).sort(
      (a, b) => b.totalQty - a.totalQty
    );

    // 3. Top sản phẩm hay hết hạn + số lượng (từ lô đã quá hạn/cận date + hàng đã thu/huỷ)
    const topMap = new Map<
      string,
      { barcode: string; name: string; incidents: number; totalQty: number }
    >();

    const addTopStat = (barcode: string, name: string, qty: number) => {
      const cur = topMap.get(barcode) ?? { barcode, name, incidents: 0, totalQty: 0 };
      cur.incidents += 1;
      cur.totalQty += qty;
      topMap.set(barcode, cur);
    };

    for (const p of pendingItems) {
      addTopStat(p.product.barcode, p.product.name, p.quantity);
    }
    for (const b of activeBatches) {
      if (daysUntilExpiry(b.expDate) <= 0) {
        addTopStat(b.product.barcode, b.product.name, b.quantity);
      }
    }

    const topExpiringProducts = Array.from(topMap.values())
      .sort((a, b) => b.totalQty - a.totalQty || b.incidents - a.incidents)
      .slice(0, 10);

    const nearExpiryBatchesCount = activeBatches.filter(
      (b) => daysUntilExpiry(b.expDate) <= b.product.alertDaysBefore
    ).length;

    const totalNeedActionQty = byHandlingRule.reduce((s, r) => s + r.totalQty, 0);

    return NextResponse.json({
      summary: {
        nearExpiryBatchesCount,
        totalNeedActionQty,
        pendingOpenCount: pendingItems.filter(
          (p) => p.status === "PENDING" || p.status === "IN_PROGRESS"
        ).length,
        unreadNotifications: unreadCount,
      },
      nearestBatches,
      byHandlingRule,
      topExpiringProducts,
      notifications,
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu Dashboard. Hãy kiểm tra DATABASE_URL trong .env." },
      { status: 500 }
    );
  }
}
