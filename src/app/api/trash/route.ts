import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getTrashPolicy, purgeExpiredTrash } from "@/lib/trash";

export async function GET(req: Request) {
  try {
    await purgeExpiredTrash();
    const policy = await getTrashPolicy();

    const { searchParams } = new URL(req.url);
    const entityType = searchParams.get("entityType")?.trim();
    const q = searchParams.get("q")?.trim();

    const where: Prisma.TrashItemWhereInput = {
      ...(entityType && entityType !== "ALL" ? { entityType } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { subtitle: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [agg, grouped, items] = await Promise.all([
      prisma.trashItem.aggregate({
        _sum: { sizeBytes: true },
        _count: true,
      }),
      prisma.trashItem.groupBy({
        by: ["entityType"],
        _count: true,
      }),
      prisma.trashItem.findMany({
        where,
        select: {
          id: true,
          entityType: true,
          entityId: true,
          title: true,
          subtitle: true,
          sizeBytes: true,
          deletedAt: true,
          expiresAt: true,
        },
        orderBy: { deletedAt: "desc" },
      }),
    ]);

    const countByType: Record<string, number> = {};
    for (const g of grouped) {
      countByType[g.entityType] = g._count;
    }

    return NextResponse.json({
      items,
      totalCount: agg._count,
      usedBytes: agg._sum.sizeBytes ?? 0,
      maxBytes: policy.maxSizeMB * 1024 * 1024,
      maxSizeMB: policy.maxSizeMB,
      retentionDays: policy.retentionDays,
      countByType,
    });
  } catch (error) {
    console.error("GET /api/trash error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách thùng rác" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const ids =
      body &&
      typeof body === "object" &&
      Array.isArray((body as { ids?: unknown }).ids)
        ? (body as { ids: unknown[] }).ids.filter(
            (id): id is string => typeof id === "string" && id.length > 0
          )
        : [];

    const res =
      ids.length > 0
        ? await prisma.trashItem.deleteMany({ where: { id: { in: ids } } })
        : await prisma.trashItem.deleteMany();

    return NextResponse.json({ ok: true, deletedCount: res.count });
  } catch (error) {
    console.error("DELETE /api/trash error:", error);
    return NextResponse.json(
      { error: "Không thể xóa dữ liệu trong thùng rác" },
      { status: 500 }
    );
  }
}
