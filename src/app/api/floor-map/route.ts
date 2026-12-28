import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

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

    return NextResponse.json({ map });
  } catch (error) {
    console.error("PUT /api/floor-map error:", error);
    return NextResponse.json({ error: "Không thể lưu sơ đồ 2D" }, { status: 500 });
  }
}
