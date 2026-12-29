import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const auditLogSchema = z.object({
  action: z.string().trim().min(1, "Thiếu action"),
  entityType: z.string().trim().min(1, "Thiếu entityType"),
  entityId: z.string().optional().nullable(),
  summary: z.string().trim().min(1, "Thiếu summary"),
  beforeData: z.unknown().optional().nullable(),
  afterData: z.unknown().optional().nullable(),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawLimit = Number(searchParams.get("limit") || "50");
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200)
      : 50;

    const items = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/audit-logs error:", error);
    return NextResponse.json(
      { error: "Không thể tải nhật ký thao tác" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const parsed = auditLogSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu nhật ký không hợp lệ" },
        { status: 400 }
      );
    }

    const { action, entityType, entityId, summary, beforeData, afterData } =
      parsed.data;

    const item = await prisma.auditLog.create({
      data: {
        action,
        entityType,
        entityId: entityId ?? null,
        summary,
        beforeData:
          beforeData === null
            ? Prisma.DbNull
            : beforeData !== undefined
              ? (beforeData as Prisma.InputJsonValue)
              : undefined,
        afterData:
          afterData === null
            ? Prisma.DbNull
            : afterData !== undefined
              ? (afterData as Prisma.InputJsonValue)
              : undefined,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/audit-logs error:", error);
    return NextResponse.json(
      { error: "Không thể ghi nhật ký thao tác" },
      { status: 500 }
    );
  }
}
