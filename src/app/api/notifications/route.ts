import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const items = await prisma.notificationLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    const unreadCount = await prisma.notificationLog.count({
      where: { isRead: false },
    });
    return NextResponse.json({ items, unreadCount });
  } catch (error) {
    console.error("GET /api/notifications error:", error);
    return NextResponse.json({ error: "Không thể tải thông báo" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    if (body.markAllRead) {
      await prisma.notificationLog.updateMany({
        where: { isRead: false },
        data: { isRead: true },
      });
    } else if (typeof body.id === "string") {
      await prisma.notificationLog.update({
        where: { id: body.id },
        data: { isRead: true },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/notifications error:", error);
    return NextResponse.json({ error: "Không thể cập nhật thông báo" }, { status: 500 });
  }
}
