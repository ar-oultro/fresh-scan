import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calcAlertDateInfo,
  daysUntilExpiry,
  resolvePullDaysBefore,
  type PullRuleItem,
} from "@/lib/utils";

type DashboardRange = "today" | "7d" | "30d";

function parseRange(raw: string | null): DashboardRange {
  if (raw === "today" || raw === "30d") return raw;
  return "7d";
}

function getRangeStartDate(range: DashboardRange): Date {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (range === "7d") {
    start.setDate(start.getDate() - 6);
  } else if (range === "30d") {
    start.setDate(start.getDate() - 29);
  }
  return start;
}

function normalizeZoneIds(raw: unknown, legacyId: string | null): string[] {
  const list = Array.isArray(raw)
    ? raw.map((x) => String(x)).filter(Boolean)
    : [];
  if (legacyId && !list.includes(legacyId)) {
    list.unshift(legacyId);
  }
  return list;
}

function getAuditBeforeQuantity(beforeData: unknown): number | null {
  if (!beforeData || typeof beforeData !== "object" || Array.isArray(beforeData)) {
    return null;
  }
  const rawQty = (beforeData as Record<string, unknown>).quantity;
  if (typeof rawQty === "number" && Number.isFinite(rawQty) && rawQty > 0) {
    return rawQty;
  }
  const parsed = Number(rawQty);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const range = parseRange(searchParams.get("range"));
    const startDate = getRangeStartDate(range);

    const [
      activeBatches,
      soldOutBatchesInRange,
      pendingItemsAll,
      pendingStatuses,
      suppliers,
      recentAuditLogs,
      notifications,
      unreadCount,
      appSetting,
    ] = await Promise.all([
      prisma.batch.findMany({
        where: { status: "ACTIVE" },
        select: {
          id: true,
          productId: true,
          mfgDate: true,
          expDate: true,
          quantity: true,
          handlingRule: {
            select: { name: true, color: true },
          },
          product: {
            select: {
              id: true,
              barcode: true,
              name: true,
              imageData: true,
              internalCode: true,
              pullDaysBefore: true,
              alertDaysBefore: true,
              mapZoneId: true,
              mapZoneIds: true,
              supplierId: true,
              supplierName: true,
              supplier: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  supportsReturn: true,
                  pullDaysBefore: true,
                  alertDaysBefore: true,
                },
              },
              defaultHandlingRule: {
                select: { name: true, color: true },
              },
            },
          },
        },
        orderBy: { expDate: "asc" },
      }),
      prisma.batch.findMany({
        where: {
          status: "SOLD_OUT",
          updatedAt: { gte: startDate },
        },
        select: {
          id: true,
          productId: true,
          quantity: true,
          updatedAt: true,
          product: {
            select: {
              id: true,
              barcode: true,
              name: true,
              imageData: true,
              supplierId: true,
              supplierName: true,
              supplier: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  supportsReturn: true,
                },
              },
            },
          },
        },
      }),
      prisma.pendingItem.findMany({
        select: {
          id: true,
          productId: true,
          quantity: true,
          status: true,
          pulledAt: true,
          handlingRule: {
            select: { name: true, color: true },
          },
          product: {
            select: {
              id: true,
              barcode: true,
              name: true,
              imageData: true,
              supplierId: true,
              supplierName: true,
              supplier: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  supportsReturn: true,
                },
              },
            },
          },
        },
        orderBy: { pulledAt: "desc" },
      }),
      prisma.pendingStatus.findMany({
        select: { code: true, isResolved: true },
      }),
      prisma.supplier.findMany({
        select: {
          id: true,
          code: true,
          name: true,
          supportsReturn: true,
          _count: { select: { products: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.auditLog.findMany({
        select: {
          id: true,
          action: true,
          summary: true,
          undone: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.notificationLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.notificationLog.count({ where: { isRead: false } }),
      prisma.appSetting.findUnique({
        where: { id: "default" },
        select: { extra: true },
      }),
    ]);

    const extraObj =
      appSetting?.extra &&
      typeof appSetting.extra === "object" &&
      !Array.isArray(appSetting.extra)
        ? (appSetting.extra as Record<string, unknown>)
        : {};
    const pullRules = Array.isArray(extraObj.pullRules)
      ? (extraObj.pullRules as PullRuleItem[])
      : null;
    const defaultPullDays =
      typeof extraObj.defaultPullDays === "number" ? extraObj.defaultPullDays : 1;

    // Recover original pre-sold-out quantity from AuditLog when batch.quantity was zeroed
    const zeroQtySoldIds = soldOutBatchesInRange
      .filter((b) => b.quantity <= 0)
      .map((b) => b.id);

    const soldQtyFromAudit = new Map<string, number>();
    if (zeroQtySoldIds.length > 0) {
      const soldLogs = await prisma.auditLog.findMany({
        where: {
          action: "BATCH_SOLD_OUT",
          undone: false,
          entityId: { in: zeroQtySoldIds },
        },
        select: { entityId: true, beforeData: true },
        orderBy: { createdAt: "desc" },
      });
      for (const log of soldLogs) {
        if (!log.entityId || soldQtyFromAudit.has(log.entityId)) continue;
        const qty = getAuditBeforeQuantity(log.beforeData);
        if (qty !== null) {
          soldQtyFromAudit.set(log.entityId, qty);
        }
      }
    }

    const unresolvedCodes =
      pendingStatuses.length > 0
        ? new Set(pendingStatuses.filter((s) => !s.isResolved).map((s) => s.code))
        : new Set(["PENDING", "IN_PROGRESS"]);

    // 1. Nearest FEFO active batches (Top 15) & KPI counts
    let expiredCount = 0;
    let needPickupTodayCount = 0;
    let nearExpiryBatchesCount = 0;
    let activeNeedActionQty = 0;

    const nearestBatches = activeBatches.slice(0, 15).map((b) => {
      const rule = b.handlingRule ?? b.product.defaultHandlingRule;
      const effectiveAlertDays =
        b.product.supplier?.alertDaysBefore ?? b.product.alertDaysBefore;
      const daysLeft = daysUntilExpiry(b.expDate);
      const { days: pullDays } = resolvePullDaysBefore({
        mfgDate: b.mfgDate,
        expDate: b.expDate,
        productPullDays: b.product.pullDaysBefore,
        supplierPullDays: b.product.supplier?.pullDaysBefore,
        pullRules,
        defaultPullDays,
      });
      const alertInfo = calcAlertDateInfo(b.expDate, effectiveAlertDays, pullDays);

      return {
        id: b.id,
        productId: b.productId,
        barcode: b.product.barcode,
        productName: b.product.name ?? null,
        imageData: b.product.imageData ?? null,
        mapZoneIds: normalizeZoneIds(b.product.mapZoneIds, b.product.mapZoneId),
        supplierName: b.product.supplier?.name ?? b.product.supplierName ?? null,
        internalCode: b.product.internalCode ?? null,
        expDate: b.expDate,
        daysLeft,
        pullDate: alertInfo.pullDateFormatted,
        daysToPull: alertInfo.daysToPull,
        pullDaysBefore: alertInfo.pullDaysBefore,
        alertDate: alertInfo.alertDateFormatted,
        alertDaysBefore: effectiveAlertDays,
        quantity: b.quantity,
        ruleName: rule?.name ?? "Chưa gán",
        ruleColor: rule?.color ?? "#64748b",
      };
    });

    // 2. Handling rule aggregation & active KPI calculation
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

    // Supplier lookup map (for active/sold/pulled aggregation)
    const supplierByNameLower = new Map<string, string>();
    type SupplierStat = {
      supplierId: string;
      code: string | null;
      name: string;
      supportsReturn: boolean;
      activeBatches: number;
      nearExpiryBatches: number;
      soldQtyInRange: number;
      pulledQtyInRange: number;
      sellThroughRate: number | null;
    };
    const supplierMap = new Map<string, SupplierStat>();

    for (const s of suppliers) {
      supplierByNameLower.set(s.name.trim().toLowerCase(), s.id);
      supplierMap.set(s.id, {
        supplierId: s.id,
        code: s.code ?? null,
        name: s.name,
        supportsReturn: s.supportsReturn,
        activeBatches: 0,
        nearExpiryBatches: 0,
        soldQtyInRange: 0,
        pulledQtyInRange: 0,
        sellThroughRate: null,
      });
    }

    const resolveSupplierStat = (prod: {
      supplierId: string | null;
      supplierName: string | null;
      supplier: { id: string; code: string | null; name: string; supportsReturn: boolean } | null;
    }): SupplierStat => {
      if (prod.supplier) {
        const existing = supplierMap.get(prod.supplier.id);
        if (existing) return existing;
        const created: SupplierStat = {
          supplierId: prod.supplier.id,
          code: prod.supplier.code ?? null,
          name: prod.supplier.name,
          supportsReturn: prod.supplier.supportsReturn,
          activeBatches: 0,
          nearExpiryBatches: 0,
          soldQtyInRange: 0,
          pulledQtyInRange: 0,
          sellThroughRate: null,
        };
        supplierMap.set(prod.supplier.id, created);
        return created;
      }

      if (prod.supplierId && supplierMap.has(prod.supplierId)) {
        return supplierMap.get(prod.supplierId)!;
      }

      const rawName = prod.supplierName?.trim();
      if (rawName) {
        const matchedId = supplierByNameLower.get(rawName.toLowerCase());
        if (matchedId && supplierMap.has(matchedId)) {
          return supplierMap.get(matchedId)!;
        }
        const syntheticId = `name:${rawName.toLowerCase()}`;
        let stat = supplierMap.get(syntheticId);
        if (!stat) {
          stat = {
            supplierId: syntheticId,
            code: null,
            name: rawName,
            supportsReturn: false,
            activeBatches: 0,
            nearExpiryBatches: 0,
            soldQtyInRange: 0,
            pulledQtyInRange: 0,
            sellThroughRate: null,
          };
          supplierMap.set(syntheticId, stat);
        }
        return stat;
      }

      const unassignedId = "unassigned";
      let unassigned = supplierMap.get(unassignedId);
      if (!unassigned) {
        unassigned = {
          supplierId: unassignedId,
          code: null,
          name: "Chưa gán NCC",
          supportsReturn: false,
          activeBatches: 0,
          nearExpiryBatches: 0,
          soldQtyInRange: 0,
          pulledQtyInRange: 0,
          sellThroughRate: null,
        };
        supplierMap.set(unassignedId, unassigned);
      }
      return unassigned;
    };

    // Slow product aggregation
    const slowMap = new Map<
      string,
      {
        barcode: string;
        name: string;
        imageData: string | null;
        incidents: number;
        pulledQty: number;
      }
    >();

    const addSlowStat = (
      barcode: string,
      name: string | null,
      imageData: string | null,
      qty: number
    ) => {
      const safeName = name?.trim() || "Chưa đặt tên";
      const cur = slowMap.get(barcode) ?? {
        barcode,
        name: safeName,
        imageData,
        incidents: 0,
        pulledQty: 0,
      };
      cur.incidents += 1;
      cur.pulledQty += qty;
      if (!cur.imageData && imageData) cur.imageData = imageData;
      slowMap.set(barcode, cur);
    };

    for (const b of activeBatches) {
      const daysLeft = daysUntilExpiry(b.expDate);
      const effectiveAlertDays =
        b.product.supplier?.alertDaysBefore ?? b.product.alertDaysBefore;
      const { days: pullDays } = resolvePullDaysBefore({
        mfgDate: b.mfgDate,
        expDate: b.expDate,
        productPullDays: b.product.pullDaysBefore,
        supplierPullDays: b.product.supplier?.pullDaysBefore,
        pullRules,
        defaultPullDays,
      });
      const alertInfo = calcAlertDateInfo(b.expDate, effectiveAlertDays, pullDays);

      if (daysLeft < 0) expiredCount += 1;
      if (alertInfo.daysToPull <= 0) {
        needPickupTodayCount += 1;
      } else if (alertInfo.daysToAlert <= 0 || alertInfo.daysToPull <= 7) {
        nearExpiryBatchesCount += 1;
      }

      if (alertInfo.mustPullNow || alertInfo.daysToAlert <= 0) {
        activeNeedActionQty += b.quantity;
        const rule = b.handlingRule ?? b.product.defaultHandlingRule;
        addRuleStat(
          rule?.name ?? "Chưa gán phương án",
          rule?.color ?? "#64748b",
          b.quantity
        );
      }

      if (alertInfo.daysToPull <= 0 && b.expDate >= startDate) {
        addSlowStat(
          b.product.barcode,
          b.product.name,
          b.product.imageData ?? null,
          b.quantity
        );
      }

      const supStat = resolveSupplierStat(b.product);
      supStat.activeBatches += 1;
      if (alertInfo.mustPullNow || alertInfo.daysToAlert <= 0) {
        supStat.nearExpiryBatches += 1;
      }
    }

    // Pending items: open counts, handling rules, range pulled metrics
    let pendingOpenCount = 0;
    let pendingOpenQty = 0;
    let pulledQtyInRange = 0;

    for (const p of pendingItemsAll) {
      if (unresolvedCodes.has(p.status)) {
        pendingOpenCount += 1;
        pendingOpenQty += p.quantity;
        addRuleStat(
          p.handlingRule?.name ?? "Chưa gán phương án",
          p.handlingRule?.color ?? "#64748b",
          p.quantity
        );
      }

      if (p.pulledAt >= startDate) {
        pulledQtyInRange += p.quantity;
        addSlowStat(
          p.product.barcode,
          p.product.name,
          p.product.imageData ?? null,
          p.quantity
        );
        const supStat = resolveSupplierStat(p.product);
        supStat.pulledQtyInRange += p.quantity;
      }
    }

    // 3. Sold-out batches in range & topFastProducts
    let soldOutQtyInRange = 0;
    const fastMap = new Map<
      string,
      {
        barcode: string;
        name: string;
        imageData: string | null;
        soldBatches: number;
        soldQty: number;
      }
    >();

    for (const b of soldOutBatchesInRange) {
      const qty = b.quantity > 0 ? b.quantity : (soldQtyFromAudit.get(b.id) ?? 1);
      soldOutQtyInRange += qty;

      const safeName = b.product.name?.trim() || "Chưa đặt tên";
      const cur = fastMap.get(b.product.barcode) ?? {
        barcode: b.product.barcode,
        name: safeName,
        imageData: b.product.imageData ?? null,
        soldBatches: 0,
        soldQty: 0,
      };
      cur.soldBatches += 1;
      cur.soldQty += qty;
      if (!cur.imageData && b.product.imageData) {
        cur.imageData = b.product.imageData;
      }
      fastMap.set(b.product.barcode, cur);

      const supStat = resolveSupplierStat(b.product);
      supStat.soldQtyInRange += qty;
    }

    const totalVelocityQty = soldOutQtyInRange + pulledQtyInRange;
    const sellThroughRate =
      totalVelocityQty > 0
        ? Math.round((soldOutQtyInRange / totalVelocityQty) * 1000) / 10
        : null;

    const topSlowProducts = Array.from(slowMap.values())
      .sort((a, b) => b.pulledQty - a.pulledQty || b.incidents - a.incidents)
      .slice(0, 8);

    const topFastProducts = Array.from(fastMap.values())
      .sort((a, b) => b.soldQty - a.soldQty || b.soldBatches - a.soldBatches)
      .slice(0, 8);

    const bySupplier = Array.from(supplierMap.values())
      .map((s) => {
        const denom = s.soldQtyInRange + s.pulledQtyInRange;
        return {
          ...s,
          sellThroughRate:
            denom > 0 ? Math.round((s.soldQtyInRange / denom) * 1000) / 10 : null,
        };
      })
      .filter(
        (s) =>
          s.activeBatches > 0 ||
          s.nearExpiryBatches > 0 ||
          s.soldQtyInRange > 0 ||
          s.pulledQtyInRange > 0 ||
          !s.supplierId.startsWith("name:")
      )
      .sort(
        (a, b) =>
          b.nearExpiryBatches - a.nearExpiryBatches ||
          b.pulledQtyInRange - a.pulledQtyInRange ||
          b.activeBatches - a.activeBatches ||
          b.soldQtyInRange - a.soldQtyInRange ||
          a.name.localeCompare(b.name, "vi")
      );

    const byHandlingRule = Array.from(ruleMap.values()).sort(
      (a, b) => b.totalQty - a.totalQty
    );

    const totalNeedActionQty = activeNeedActionQty + pendingOpenQty;

    return NextResponse.json({
      range,
      summary: {
        expiredCount,
        needPickupTodayCount,
        nearExpiryBatchesCount,
        totalNeedActionQty,
        pendingOpenCount,
        soldOutQtyInRange,
        pulledQtyInRange,
        sellThroughRate,
        unreadNotifications: unreadCount,
      },
      nearestBatches,
      topSlowProducts,
      topFastProducts,
      bySupplier,
      byHandlingRule,
      recentAuditLogs,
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
