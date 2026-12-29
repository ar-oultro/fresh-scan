import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type TrashEntityType =
  | "PRODUCT"
  | "BATCH"
  | "PENDING_ITEM"
  | "SUPPLIER"
  | "HANDLING_RULE"
  | "PENDING_STATUS"
  | "CUSTOM_FIELD"
  | "MAP_BLOCK";

export const DEFAULT_TRASH_RETENTION_DAYS = 30;
export const DEFAULT_TRASH_MAX_MB = 50;

export async function getTrashPolicy(): Promise<{
  retentionDays: number;
  maxSizeMB: number;
}> {
  const setting = await prisma.appSetting.findUnique({
    where: { id: "default" },
    select: { extra: true },
  });
  const extra =
    setting?.extra && typeof setting.extra === "object" && !Array.isArray(setting.extra)
      ? (setting.extra as Record<string, unknown>)
      : {};
  const retentionDays =
    typeof extra.trashRetentionDays === "number" && Number.isFinite(extra.trashRetentionDays)
      ? extra.trashRetentionDays
      : DEFAULT_TRASH_RETENTION_DAYS;
  const maxSizeMB =
    typeof extra.trashMaxSizeMB === "number" && Number.isFinite(extra.trashMaxSizeMB) && extra.trashMaxSizeMB > 0
      ? extra.trashMaxSizeMB
      : DEFAULT_TRASH_MAX_MB;
  return { retentionDays, maxSizeMB };
}

export async function purgeExpiredTrash(): Promise<number> {
  const res = await prisma.trashItem.deleteMany({
    where: {
      expiresAt: {
        not: null,
        lt: new Date(),
      },
    },
  });
  return res.count;
}

export async function moveToTrash(params: {
  entityType: TrashEntityType;
  entityId: string;
  title: string;
  subtitle?: string | null;
  payload: unknown;
}) {
  const { retentionDays } = await getTrashPolicy();
  const serialized = JSON.stringify(params.payload ?? {});
  const sizeBytes = Buffer.byteLength(serialized, "utf8");
  const expiresAt =
    retentionDays > 0
      ? new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)
      : null;

  return prisma.trashItem.create({
    data: {
      entityType: params.entityType,
      entityId: params.entityId,
      title: params.title,
      subtitle: params.subtitle ?? null,
      payload: JSON.parse(serialized) as Prisma.InputJsonValue,
      sizeBytes,
      expiresAt,
    },
  });
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asStrArray(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((x): x is string => typeof x === "string") : [];
}

/**
 * Khôi phục bản ghi từ Thùng rác về ĐÚNG VỊ TRÍ & LIÊN KẾT cũ.
 */
export async function restoreFromTrash(trashId: string): Promise<{
  ok: boolean;
  message: string;
  entityType?: string;
}> {
  const item = await prisma.trashItem.findUnique({ where: { id: trashId } });
  if (!item) {
    return { ok: false, message: "Mục thùng rác không tồn tại hoặc đã bị xóa." };
  }

  const data = asObj(item.payload);

  switch (item.entityType as TrashEntityType) {
    case "PRODUCT": {
      const p = asObj(data.product);
      const barcode = String(p.barcode ?? "");
      if (!barcode) return { ok: false, message: "Dữ liệu sản phẩm không hợp lệ." };

      const conflict = await prisma.product.findUnique({ where: { barcode } });
      if (conflict) {
        return {
          ok: false,
          message: `Mã vạch ${barcode} đã tồn tại trong danh mục hiện tại. Hãy xóa/đổi mã bản mới trước khi khôi phục.`,
        };
      }

      const batches = Array.isArray(data.batches) ? data.batches : [];
      const pendingItems = Array.isArray(data.pendingItems) ? data.pendingItems : [];

      await prisma.$transaction(async (tx) => {
        // Kiểm tra khóa ngoại supplier & handlingRule có còn tồn tại không
        const supplierId =
          typeof p.supplierId === "string" && p.supplierId
            ? (await tx.supplier.findUnique({ where: { id: p.supplierId }, select: { id: true } }))?.id ?? null
            : null;
        const defaultHandlingRuleId =
          typeof p.defaultHandlingRuleId === "string" && p.defaultHandlingRuleId
            ? (await tx.handlingRule.findUnique({ where: { id: p.defaultHandlingRuleId }, select: { id: true } }))?.id ?? null
            : null;

        await tx.product.create({
          data: {
            id: String(p.id ?? item.entityId),
            barcode,
            internalCode: typeof p.internalCode === "string" ? p.internalCode : null,
            name: typeof p.name === "string" ? p.name : null,
            imageData: typeof p.imageData === "string" ? p.imageData : null,
            supplierName: typeof p.supplierName === "string" ? p.supplierName : null,
            supplierId,
            pullDaysBefore: typeof p.pullDaysBefore === "number" ? p.pullDaysBefore : null,
            alertDaysBefore: typeof p.alertDaysBefore === "number" ? p.alertDaysBefore : 7,
            defaultHandlingRuleId,
            mapZoneId: typeof p.mapZoneId === "string" ? p.mapZoneId : null,
            mapZoneIds: asStrArray(p.mapZoneIds),
            customData: asObj(p.customData) as Prisma.InputJsonValue,
          },
        });

        const restoredBatchIds = new Set<string>();
        for (const rawB of batches) {
          const b = asObj(rawB);
          const ruleId =
            typeof b.handlingRuleId === "string" && b.handlingRuleId
              ? (await tx.handlingRule.findUnique({ where: { id: b.handlingRuleId }, select: { id: true } }))?.id ?? null
              : null;
          const bId = String(b.id ?? "");
          await tx.batch.create({
            data: {
              ...(bId ? { id: bId } : {}),
              productId: String(p.id ?? item.entityId),
              mfgDate: b.mfgDate ? new Date(String(b.mfgDate)) : null,
              expDate: new Date(String(b.expDate)),
              quantity: typeof b.quantity === "number" ? b.quantity : 1,
              status: typeof b.status === "string" ? b.status : "ACTIVE",
              handlingRuleId: ruleId,
              customData: asObj(b.customData) as Prisma.InputJsonValue,
            },
          });
          if (bId) restoredBatchIds.add(bId);
        }

        for (const rawPi of pendingItems) {
          const pi = asObj(rawPi);
          const ruleId =
            typeof pi.handlingRuleId === "string" && pi.handlingRuleId
              ? (await tx.handlingRule.findUnique({ where: { id: pi.handlingRuleId }, select: { id: true } }))?.id ?? null
              : null;
          const batchId =
            typeof pi.batchId === "string" && restoredBatchIds.has(pi.batchId) ? pi.batchId : null;
          await tx.pendingItem.create({
            data: {
              ...(typeof pi.id === "string" ? { id: pi.id } : {}),
              productId: String(p.id ?? item.entityId),
              batchId,
              handlingRuleId: ruleId,
              quantity: typeof pi.quantity === "number" ? pi.quantity : 1,
              expDate: new Date(String(pi.expDate)),
              status: typeof pi.status === "string" ? pi.status : "PENDING",
              note: typeof pi.note === "string" ? pi.note : null,
              customData: asObj(pi.customData) as Prisma.InputJsonValue,
              pulledAt: pi.pulledAt ? new Date(String(pi.pulledAt)) : new Date(),
              resolvedAt: pi.resolvedAt ? new Date(String(pi.resolvedAt)) : null,
            },
          });
        }

        await tx.trashItem.delete({ where: { id: trashId } });
      });

      return {
        ok: true,
        entityType: "PRODUCT",
        message: `Đã khôi phục sản phẩm ${barcode} kèm ${batches.length} lô hàng và ${pendingItems.length} hàng chờ.`,
      };
    }

    case "SUPPLIER": {
      const s = asObj(data.supplier);
      const code = typeof s.code === "string" && s.code.trim() ? s.code.trim() : null;
      if (code) {
        const conflict = await prisma.supplier.findUnique({ where: { code } });
        if (conflict) {
          return { ok: false, message: `Mã NCC ${code} đã tồn tại trong danh sách hiện tại.` };
        }
      }
      const linkedProductIds = asStrArray(data.linkedProductIds);
      const supId = String(s.id ?? item.entityId);

      await prisma.$transaction(async (tx) => {
        await tx.supplier.create({
          data: {
            id: supId,
            code,
            name: String(s.name ?? item.title),
            phone: typeof s.phone === "string" ? s.phone : null,
            supportsReturn: typeof s.supportsReturn === "boolean" ? s.supportsReturn : true,
            pullDaysBefore: typeof s.pullDaysBefore === "number" ? s.pullDaysBefore : 1,
            alertDaysBefore: typeof s.alertDaysBefore === "number" ? s.alertDaysBefore : 7,
            note: typeof s.note === "string" ? s.note : null,
            customData: asObj(s.customData) as Prisma.InputJsonValue,
          },
        });
        if (linkedProductIds.length > 0) {
          await tx.product.updateMany({
            where: { id: { in: linkedProductIds }, supplierId: null },
            data: { supplierId: supId, supplierName: String(s.name ?? item.title) },
          });
        }
        await tx.trashItem.delete({ where: { id: trashId } });
      });

      return {
        ok: true,
        entityType: "SUPPLIER",
        message: `Đã khôi phục NCC ${item.title} và nối lại liên kết cho ${linkedProductIds.length} sản phẩm.`,
      };
    }

    case "HANDLING_RULE": {
      const r = asObj(data.rule);
      const ruleId = String(r.id ?? item.entityId);
      const linkedProductIds = asStrArray(data.linkedProductIds);
      const linkedBatchIds = asStrArray(data.linkedBatchIds);

      await prisma.$transaction(async (tx) => {
        await tx.handlingRule.create({
          data: {
            id: ruleId,
            name: String(r.name ?? item.title),
            supplierName: typeof r.supplierName === "string" ? r.supplierName : null,
            daysBeforeExpiry: typeof r.daysBeforeExpiry === "number" ? r.daysBeforeExpiry : 7,
            color: typeof r.color === "string" ? r.color : "#f59e0b",
            description: typeof r.description === "string" ? r.description : null,
            isActive: typeof r.isActive === "boolean" ? r.isActive : true,
            customData: asObj(r.customData) as Prisma.InputJsonValue,
          },
        });
        if (linkedProductIds.length > 0) {
          await tx.product.updateMany({
            where: { id: { in: linkedProductIds }, defaultHandlingRuleId: null },
            data: { defaultHandlingRuleId: ruleId },
          });
        }
        if (linkedBatchIds.length > 0) {
          await tx.batch.updateMany({
            where: { id: { in: linkedBatchIds }, handlingRuleId: null },
            data: { handlingRuleId: ruleId },
          });
        }
        await tx.trashItem.delete({ where: { id: trashId } });
      });

      return { ok: true, entityType: "HANDLING_RULE", message: `Đã khôi phục phương án "${item.title}".` };
    }

    case "PENDING_ITEM": {
      const pi = asObj(data.pendingItem);
      const productId = String(pi.productId ?? "");
      const productExists = productId
        ? await prisma.product.findUnique({ where: { id: productId }, select: { id: true } })
        : null;
      if (!productExists) {
        return {
          ok: false,
          message: "Sản phẩm gốc của mục hàng chờ này hiện đang nằm trong Thùng rác. Hãy khôi phục Sản phẩm trước.",
        };
      }

      await prisma.$transaction(async (tx) => {
        const batchId =
          typeof pi.batchId === "string" && pi.batchId
            ? (await tx.batch.findUnique({ where: { id: pi.batchId }, select: { id: true } }))?.id ?? null
            : null;
        const ruleId =
          typeof pi.handlingRuleId === "string" && pi.handlingRuleId
            ? (await tx.handlingRule.findUnique({ where: { id: pi.handlingRuleId }, select: { id: true } }))?.id ?? null
            : null;

        await tx.pendingItem.create({
          data: {
            id: String(pi.id ?? item.entityId),
            productId,
            batchId,
            handlingRuleId: ruleId,
            quantity: typeof pi.quantity === "number" ? pi.quantity : 1,
            expDate: new Date(String(pi.expDate)),
            status: typeof pi.status === "string" ? pi.status : "PENDING",
            note: typeof pi.note === "string" ? pi.note : null,
            customData: asObj(pi.customData) as Prisma.InputJsonValue,
            pulledAt: pi.pulledAt ? new Date(String(pi.pulledAt)) : new Date(),
            resolvedAt: pi.resolvedAt ? new Date(String(pi.resolvedAt)) : null,
          },
        });
        await tx.trashItem.delete({ where: { id: trashId } });
      });

      return { ok: true, entityType: "PENDING_ITEM", message: `Đã khôi phục mục hàng chờ "${item.title}".` };
    }

    case "PENDING_STATUS": {
      const st = asObj(data.status);
      const code = String(st.code ?? "");
      if (code) {
        const conflict = await prisma.pendingStatus.findUnique({ where: { code } });
        if (conflict) return { ok: false, message: `Mã trạng thái ${code} đã tồn tại.` };
      }
      await prisma.$transaction(async (tx) => {
        await tx.pendingStatus.create({
          data: {
            id: String(st.id ?? item.entityId),
            code: code || `ST_${Date.now()}`,
            label: String(st.label ?? item.title),
            color: typeof st.color === "string" ? st.color : "#f59e0b",
            isResolved: Boolean(st.isResolved),
            sortOrder: typeof st.sortOrder === "number" ? st.sortOrder : 0,
          },
        });
        await tx.trashItem.delete({ where: { id: trashId } });
      });
      return { ok: true, entityType: "PENDING_STATUS", message: `Đã khôi phục trạng thái "${item.title}".` };
    }

    case "CUSTOM_FIELD": {
      const cf = asObj(data.field);
      const scope = String(cf.scope ?? "PRODUCT");
      const key = String(cf.key ?? "");
      const conflict = await prisma.customField.findUnique({
        where: { scope_key: { scope, key } },
      });
      if (conflict) {
        return { ok: false, message: `Cột "${key}" đã tồn tại trong bảng ${scope}.` };
      }
      await prisma.$transaction(async (tx) => {
        await tx.customField.create({
          data: {
            id: String(cf.id ?? item.entityId),
            scope,
            key,
            label: String(cf.label ?? item.title),
            fieldType: typeof cf.fieldType === "string" ? cf.fieldType : "TEXT",
            options: cf.options ? (cf.options as Prisma.InputJsonValue) : undefined,
            config: asObj(cf.config) as Prisma.InputJsonValue,
            defaultValue: typeof cf.defaultValue === "string" ? cf.defaultValue : null,
            isSystem: Boolean(cf.isSystem),
            isKey: false,
            isRequired: Boolean(cf.isRequired),
            showOnScan: typeof cf.showOnScan === "boolean" ? cf.showOnScan : true,
            showInTable: typeof cf.showInTable === "boolean" ? cf.showInTable : true,
            sortOrder: typeof cf.sortOrder === "number" ? cf.sortOrder : 0,
          },
        });
        await tx.trashItem.delete({ where: { id: trashId } });
      });
      return {
        ok: true,
        entityType: "CUSTOM_FIELD",
        message: `Đã khôi phục cột "${item.title}" về đúng vị trí cũ (toàn bộ dữ liệu cũ của cột sẽ tự hiện lại).`,
      };
    }

    case "MAP_BLOCK": {
      const block = asObj(data.block);
      const blockId = String(block.id ?? item.entityId);
      const linkedProductIds = asStrArray(data.linkedProductIds);

      await prisma.$transaction(async (tx) => {
        const floorMap = await tx.floorMap.findFirst();
        if (floorMap) {
          const currentBlocks: Prisma.InputJsonValue[] = Array.isArray(floorMap.blocks)
            ? ([...floorMap.blocks] as Prisma.InputJsonValue[])
            : [];
          const exists = currentBlocks.some((b) => asObj(b).id === blockId);
          if (!exists) {
            currentBlocks.push(block as Prisma.InputJsonValue);
            await tx.floorMap.update({
              where: { id: floorMap.id },
              data: { blocks: currentBlocks as Prisma.InputJsonValue },
            });
          }
        }
        // Gắn lại blockId vào mapZoneIds của các SP từng nằm ở ô này
        if (linkedProductIds.length > 0) {
          const prods = await tx.product.findMany({
            where: { id: { in: linkedProductIds } },
            select: { id: true, mapZoneIds: true, mapZoneId: true },
          });
          for (const pr of prods) {
            const zones = asStrArray(pr.mapZoneIds);
            if (!zones.includes(blockId)) {
              const nextZones = [...zones, blockId];
              await tx.product.update({
                where: { id: pr.id },
                data: { mapZoneIds: nextZones, mapZoneId: pr.mapZoneId ?? blockId },
              });
            }
          }
        }
        await tx.trashItem.delete({ where: { id: trashId } });
      });

      return {
        ok: true,
        entityType: "MAP_BLOCK",
        message: `Đã khôi phục ô "${item.title}" về đúng tọa độ cũ trên Sơ đồ 2D.`,
      };
    }

    default:
      return { ok: false, message: "Loại dữ liệu thùng rác không được hỗ trợ." };
  }
}
