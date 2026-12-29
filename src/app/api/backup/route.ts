import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const backupPayloadSchema = z.object({
  suppliers: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  handlingRules: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  pendingStatuses: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  products: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  batches: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  pendingItems: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  customFields: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  floorMaps: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  appSettings: z.array(z.record(z.string(), z.unknown())).optional().default([]),
});

function toDateOrUndefined(val: unknown): Date | undefined {
  if (typeof val !== "string" && !(val instanceof Date)) return undefined;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function toDateOrNull(val: unknown): Date | null {
  if (val === null || val === undefined || val === "") return null;
  const d = new Date(val as string);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toStringOrNull(val: unknown): string | null {
  if (typeof val === "string") return val;
  return null;
}

function toJsonValue(val: unknown, fallback: Prisma.InputJsonValue = {}): Prisma.InputJsonValue {
  if (val === null || val === undefined) return fallback;
  return val as Prisma.InputJsonValue;
}

export async function GET(req: Request) {
  try {
    const [
      suppliers,
      handlingRules,
      pendingStatuses,
      products,
      batches,
      pendingItems,
      customFields,
      floorMaps,
      appSettings,
    ] = await Promise.all([
      prisma.supplier.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.handlingRule.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.pendingStatus.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.product.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.batch.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.pendingItem.findMany({ orderBy: { pulledAt: "asc" } }),
      prisma.customField.findMany({ orderBy: [{ scope: "asc" }, { sortOrder: "asc" }] }),
      prisma.floorMap.findMany(),
      prisma.appSetting.findMany(),
    ]);

    const exportedAt = new Date().toISOString();
    const payload = {
      version: 1,
      app: "FujiMart FreshScan",
      exportedAt,
      counts: {
        suppliers: suppliers.length,
        handlingRules: handlingRules.length,
        pendingStatuses: pendingStatuses.length,
        products: products.length,
        batches: batches.length,
        pendingItems: pendingItems.length,
        customFields: customFields.length,
        floorMaps: floorMaps.length,
        appSettings: appSettings.length,
      },
      data: {
        suppliers,
        handlingRules,
        pendingStatuses,
        products,
        batches,
        pendingItems,
        customFields,
        floorMaps,
        appSettings,
      },
    };

    const { searchParams } = new URL(req.url);
    if (searchParams.get("download") === "1") {
      const filename = `fujimart-freshscan-backup-${exportedAt.slice(0, 10)}.json`;
      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    return NextResponse.json(payload);
  } catch (error) {
    console.error("GET /api/backup error:", error);
    return NextResponse.json(
      { error: "Không thể xuất dữ liệu sao lưu" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const rawBody = (await req.json()) as Record<string, unknown>;
    const source =
      rawBody && typeof rawBody === "object" && "data" in rawBody && rawBody.data && typeof rawBody.data === "object"
        ? rawBody.data
        : rawBody;

    const parsed = backupPayloadSchema.safeParse(source);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "File JSON backup không đúng cấu trúc dữ liệu FreshScan" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restored = {
      suppliers: 0,
      handlingRules: 0,
      pendingStatuses: 0,
      products: 0,
      batches: 0,
      pendingItems: 0,
      customFields: 0,
      floorMaps: 0,
      appSettings: 0,
    };

    const supplierIdMap = new Map<string, string>();
    const handlingRuleIdSet = new Set<string>();
    const productIdMap = new Map<string, string>();
    const batchIdSet = new Set<string>();

    // 1. Suppliers
    for (const row of d.suppliers) {
      const id = toStringOrNull(row.id);
      const name = toStringOrNull(row.name);
      if (!id || !name) continue;
      const code = toStringOrNull(row.code);
      const payload = {
        code,
        name,
        phone: toStringOrNull(row.phone),
        supportsReturn: typeof row.supportsReturn === "boolean" ? row.supportsReturn : true,
        alertDaysBefore: typeof row.alertDaysBefore === "number" ? row.alertDaysBefore : 7,
        note: toStringOrNull(row.note),
        customData: toJsonValue(row.customData, {}),
      };

      const existingById = await prisma.supplier.findUnique({ where: { id }, select: { id: true } });
      if (existingById) {
        await prisma.supplier.update({ where: { id }, data: payload });
        supplierIdMap.set(id, id);
      } else if (code) {
        const existingByCode = await prisma.supplier.findUnique({ where: { code }, select: { id: true } });
        if (existingByCode) {
          await prisma.supplier.update({ where: { id: existingByCode.id }, data: payload });
          supplierIdMap.set(id, existingByCode.id);
        } else {
          await prisma.supplier.create({ data: { id, ...payload } });
          supplierIdMap.set(id, id);
        }
      } else {
        await prisma.supplier.create({ data: { id, ...payload } });
        supplierIdMap.set(id, id);
      }
      restored.suppliers += 1;
    }

    // 2. HandlingRules
    for (const row of d.handlingRules) {
      const id = toStringOrNull(row.id);
      const name = toStringOrNull(row.name);
      if (!id || !name) continue;
      await prisma.handlingRule.upsert({
        where: { id },
        update: {
          name,
          supplierName: toStringOrNull(row.supplierName),
          daysBeforeExpiry: typeof row.daysBeforeExpiry === "number" ? row.daysBeforeExpiry : 7,
          color: toStringOrNull(row.color) ?? "#f59e0b",
          description: toStringOrNull(row.description),
          isActive: typeof row.isActive === "boolean" ? row.isActive : true,
          customData: toJsonValue(row.customData, {}),
        },
        create: {
          id,
          name,
          supplierName: toStringOrNull(row.supplierName),
          daysBeforeExpiry: typeof row.daysBeforeExpiry === "number" ? row.daysBeforeExpiry : 7,
          color: toStringOrNull(row.color) ?? "#f59e0b",
          description: toStringOrNull(row.description),
          isActive: typeof row.isActive === "boolean" ? row.isActive : true,
          customData: toJsonValue(row.customData, {}),
        },
      });
      handlingRuleIdSet.add(id);
      restored.handlingRules += 1;
    }

    // Load existing handlingRule IDs in case backup references existing DB rules
    const allRuleIds = await prisma.handlingRule.findMany({ select: { id: true } });
    for (const r of allRuleIds) handlingRuleIdSet.add(r.id);

    // 3. PendingStatuses
    for (const row of d.pendingStatuses) {
      const id = toStringOrNull(row.id);
      const code = toStringOrNull(row.code);
      const label = toStringOrNull(row.label);
      if (!id || !code || !label) continue;
      const payload = {
        code,
        label,
        color: toStringOrNull(row.color) ?? "#f59e0b",
        isResolved: typeof row.isResolved === "boolean" ? row.isResolved : false,
        sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 0,
      };
      const existingByCode = await prisma.pendingStatus.findUnique({ where: { code }, select: { id: true } });
      if (existingByCode) {
        await prisma.pendingStatus.update({ where: { id: existingByCode.id }, data: payload });
      } else {
        await prisma.pendingStatus.upsert({
          where: { id },
          update: payload,
          create: { id, ...payload },
        });
      }
      restored.pendingStatuses += 1;
    }

    // 4. CustomFields
    for (const row of d.customFields) {
      const id = toStringOrNull(row.id);
      const scope = toStringOrNull(row.scope) ?? "PRODUCT";
      const key = toStringOrNull(row.key);
      const label = toStringOrNull(row.label);
      if (!id || !key || !label) continue;
      const payload = {
        scope,
        key,
        label,
        fieldType: toStringOrNull(row.fieldType) ?? "TEXT",
        options: row.options === null || row.options === undefined ? Prisma.JsonNull : (row.options as Prisma.InputJsonValue),
        config: toJsonValue(row.config, {}),
        defaultValue: toStringOrNull(row.defaultValue),
        isSystem: typeof row.isSystem === "boolean" ? row.isSystem : false,
        isKey: typeof row.isKey === "boolean" ? row.isKey : false,
        isRequired: typeof row.isRequired === "boolean" ? row.isRequired : false,
        showOnScan: typeof row.showOnScan === "boolean" ? row.showOnScan : true,
        showInTable: typeof row.showInTable === "boolean" ? row.showInTable : true,
        sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : 0,
      };
      await prisma.customField.upsert({
        where: { scope_key: { scope, key } },
        update: payload,
        create: { id, ...payload },
      });
      restored.customFields += 1;
    }

    // 5. FloorMaps
    for (const row of d.floorMaps) {
      const id = toStringOrNull(row.id);
      if (!id) continue;
      await prisma.floorMap.upsert({
        where: { id },
        update: {
          name: toStringOrNull(row.name) ?? "Mặt bằng siêu thị",
          width: typeof row.width === "number" ? row.width : 1000,
          height: typeof row.height === "number" ? row.height : 650,
          blocks: toJsonValue(row.blocks, []),
        },
        create: {
          id,
          name: toStringOrNull(row.name) ?? "Mặt bằng siêu thị",
          width: typeof row.width === "number" ? row.width : 1000,
          height: typeof row.height === "number" ? row.height : 650,
          blocks: toJsonValue(row.blocks, []),
        },
      });
      restored.floorMaps += 1;
    }

    // 6. AppSettings
    for (const row of d.appSettings) {
      const id = toStringOrNull(row.id) ?? "default";
      const payload = {
        storeName: toStringOrNull(row.storeName) ?? "FujiMart — Fresh Everyday",
        branchName: toStringOrNull(row.branchName) ?? "Khu Đông – Mát",
        bgOpacity: typeof row.bgOpacity === "number" ? row.bgOpacity : 0.18,
        bgBlur: typeof row.bgBlur === "number" ? row.bgBlur : 6,
        buttonSize: toStringOrNull(row.buttonSize) ?? "large",
        coldRoomMode: typeof row.coldRoomMode === "boolean" ? row.coldRoomMode : false,
        defaultAlertDays: typeof row.defaultAlertDays === "number" ? row.defaultAlertDays : 7,
        soundEnabled: typeof row.soundEnabled === "boolean" ? row.soundEnabled : true,
        vibrateEnabled: typeof row.vibrateEnabled === "boolean" ? row.vibrateEnabled : true,
        autoMergeSameExp: typeof row.autoMergeSameExp === "boolean" ? row.autoMergeSameExp : true,
        barcodeFormats: toJsonValue(row.barcodeFormats, [
          "ean_13",
          "ean_8",
          "upc_a",
          "upc_e",
          "code_128",
          "itf",
          "qr_code",
        ]),
        disableAuth: typeof row.disableAuth === "boolean" ? row.disableAuth : true,
        extra: toJsonValue(row.extra, {}),
      };
      await prisma.appSetting.upsert({
        where: { id },
        update: payload,
        create: { id, ...payload },
      });
      restored.appSettings += 1;
    }

    // Cache existing supplier IDs in DB to protect FKs
    const allSupplierIds = new Set(
      (await prisma.supplier.findMany({ select: { id: true } })).map((s) => s.id)
    );

    // 7. Products
    for (const row of d.products) {
      const id = toStringOrNull(row.id);
      const barcode = toStringOrNull(row.barcode);
      if (!id || !barcode) continue;

      const rawSupplierId = toStringOrNull(row.supplierId);
      const mappedSupplierId = rawSupplierId
        ? supplierIdMap.get(rawSupplierId) ?? (allSupplierIds.has(rawSupplierId) ? rawSupplierId : null)
        : null;

      const rawRuleId = toStringOrNull(row.defaultHandlingRuleId);
      const mappedRuleId = rawRuleId && handlingRuleIdSet.has(rawRuleId) ? rawRuleId : null;

      const payload = {
        barcode,
        internalCode: toStringOrNull(row.internalCode),
        name: toStringOrNull(row.name),
        imageData: toStringOrNull(row.imageData),
        supplierName: toStringOrNull(row.supplierName),
        supplierId: mappedSupplierId,
        alertDaysBefore: typeof row.alertDaysBefore === "number" ? row.alertDaysBefore : 7,
        defaultHandlingRuleId: mappedRuleId,
        mapZoneId: toStringOrNull(row.mapZoneId),
        mapZoneIds: toJsonValue(row.mapZoneIds, []),
        customData: toJsonValue(row.customData, {}),
      };

      const existingById = await prisma.product.findUnique({ where: { id }, select: { id: true } });
      if (existingById) {
        await prisma.product.update({ where: { id }, data: payload });
        productIdMap.set(id, id);
      } else {
        const existingByBarcode = await prisma.product.findUnique({ where: { barcode }, select: { id: true } });
        if (existingByBarcode) {
          await prisma.product.update({ where: { id: existingByBarcode.id }, data: payload });
          productIdMap.set(id, existingByBarcode.id);
        } else {
          await prisma.product.create({ data: { id, ...payload } });
          productIdMap.set(id, id);
        }
      }
      restored.products += 1;
    }

    const allProductIds = new Set(
      (await prisma.product.findMany({ select: { id: true } })).map((p) => p.id)
    );

    // 8. Batches
    for (const row of d.batches) {
      const id = toStringOrNull(row.id);
      const rawProductId = toStringOrNull(row.productId);
      const expDate = toDateOrUndefined(row.expDate);
      if (!id || !rawProductId || !expDate) continue;

      const mappedProductId = productIdMap.get(rawProductId) ?? rawProductId;
      if (!allProductIds.has(mappedProductId)) continue;

      const rawRuleId = toStringOrNull(row.handlingRuleId);
      const mappedRuleId = rawRuleId && handlingRuleIdSet.has(rawRuleId) ? rawRuleId : null;

      const payload = {
        productId: mappedProductId,
        mfgDate: toDateOrNull(row.mfgDate),
        expDate,
        quantity: typeof row.quantity === "number" ? row.quantity : 1,
        status: toStringOrNull(row.status) ?? "ACTIVE",
        handlingRuleId: mappedRuleId,
        customData: toJsonValue(row.customData, {}),
        createdById: toStringOrNull(row.createdById),
      };

      await prisma.batch.upsert({
        where: { id },
        update: payload,
        create: { id, ...payload },
      });
      batchIdSet.add(id);
      restored.batches += 1;
    }

    const allBatchIds = new Set(
      (await prisma.batch.findMany({ select: { id: true } })).map((b) => b.id)
    );
    for (const bId of allBatchIds) batchIdSet.add(bId);

    // 9. PendingItems
    for (const row of d.pendingItems) {
      const id = toStringOrNull(row.id);
      const rawProductId = toStringOrNull(row.productId);
      const expDate = toDateOrUndefined(row.expDate);
      if (!id || !rawProductId || !expDate) continue;

      const mappedProductId = productIdMap.get(rawProductId) ?? rawProductId;
      if (!allProductIds.has(mappedProductId)) continue;

      const rawBatchId = toStringOrNull(row.batchId);
      const mappedBatchId = rawBatchId && batchIdSet.has(rawBatchId) ? rawBatchId : null;

      const rawRuleId = toStringOrNull(row.handlingRuleId);
      const mappedRuleId = rawRuleId && handlingRuleIdSet.has(rawRuleId) ? rawRuleId : null;

      const payload = {
        productId: mappedProductId,
        batchId: mappedBatchId,
        handlingRuleId: mappedRuleId,
        quantity: typeof row.quantity === "number" ? row.quantity : 1,
        expDate,
        status: toStringOrNull(row.status) ?? "PENDING",
        note: toStringOrNull(row.note),
        customData: toJsonValue(row.customData, {}),
        pulledById: toStringOrNull(row.pulledById),
        pulledAt: toDateOrUndefined(row.pulledAt) ?? new Date(),
        resolvedAt: toDateOrNull(row.resolvedAt),
      };

      await prisma.pendingItem.upsert({
        where: { id },
        update: payload,
        create: { id, ...payload },
      });
      restored.pendingItems += 1;
    }

    const totalRestored = Object.values(restored).reduce((sum, n) => sum + n, 0);

    return NextResponse.json({
      ok: true,
      restored,
      totalRestored,
    });
  } catch (error) {
    console.error("POST /api/backup error:", error);
    return NextResponse.json(
      { error: "Khôi phục dữ liệu thất bại. Vui lòng kiểm tra file JSON." },
      { status: 500 }
    );
  }
}
