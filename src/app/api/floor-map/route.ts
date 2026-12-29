import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { moveToTrash } from "@/lib/trash";

const blockSchema = z.object({
  id: z.string(),
  label: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().min(30),
  h: z.number().min(30),
  color: z.string(),
  textColor: z.string().default("#ffffff"),
});

const saveMapSchema = z.object({
  name: z.string().min(1).default("Mặt bằng siêu thị"),
  width: z.number().int().min(400).max(2400).default(1000),
  height: z.number().int().min(300).max(1600).default(650),
  blocks: z.array(blockSchema),
});

export async function GET() {
  try {
    let map = await prisma.floorMap.findFirst();
    if (!map) {
      map = await prisma.floorMap.create({
        data: {
          name: "Mặt bằng khu Đông – Mát",
          width: 1000,
          height: 620,
          blocks: [
            { id: "b1", label: "Tủ Đông 1", x: 40, y: 40, w: 180, h: 100, color: "#0284c7", textColor: "#ffffff" },
            { id: "b2", label: "Tủ Mát Sữa", x: 250, y: 40, w: 200, h: 100, color: "#059669", textColor: "#ffffff" },
          ],
        },
      });
    }
    return NextResponse.json({ map });
  } catch (error) {
    console.error("GET /api/floor-map error:", error);
    return NextResponse.json({ error: "Không thể tải sơ đồ 2D" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const parsed = saveMapSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Dữ liệu sơ đồ không hợp lệ" }, { status: 400 });
    }
    const existing = await prisma.floorMap.findFirst();
    const trashIds: string[] = [];

    if (existing && Array.isArray(existing.blocks)) {
      const nextIds = new Set(parsed.data.blocks.map((b) => b.id));
      for (const rawBlk of existing.blocks) {
        if (!rawBlk || typeof rawBlk !== "object" || Array.isArray(rawBlk)) {
          continue;
        }
        const blk = rawBlk as {
          id?: unknown;
          label?: unknown;
          x?: unknown;
          y?: unknown;
          [key: string]: unknown;
        };
        if (typeof blk.id !== "string" || !blk.id || nextIds.has(blk.id)) {
          continue;
        }
        const blkId = blk.id;
        const blkLabel = typeof blk.label === "string" ? blk.label : "";
        const blkX = typeof blk.x === "number" ? blk.x : 0;
        const blkY = typeof blk.y === "number" ? blk.y : 0;

        const linkedProds = await prisma.product.findMany({
          where: {
            OR: [
              { mapZoneId: blkId },
              { mapZoneIds: { array_contains: [blkId] } },
            ],
          },
          select: { id: true },
        });
        const linkedProductIds = linkedProds.map((p) => p.id);

        const trash = await moveToTrash({
          entityType: "MAP_BLOCK",
          entityId: blkId,
          title: blkLabel || blkId,
          subtitle: `Tọa độ (${blkX}, ${blkY}) • ${linkedProductIds.length} SP`,
          payload: { block: blk, linkedProductIds },
        });
        trashIds.push(trash.id);
      }
    }

    const map = existing
      ? await prisma.floorMap.update({
          where: { id: existing.id },
          data: {
            name: parsed.data.name,
            width: parsed.data.width,
            height: parsed.data.height,
            blocks: parsed.data.blocks as object[],
          },
        })
      : await prisma.floorMap.create({
          data: {
            name: parsed.data.name,
            width: parsed.data.width,
            height: parsed.data.height,
            blocks: parsed.data.blocks as object[],
          },
        });

    return NextResponse.json({ map, trashIds });
  } catch (error) {
    console.error("PUT /api/floor-map error:", error);
    return NextResponse.json({ error: "Không thể lưu sơ đồ 2D" }, { status: 500 });
  }
}
