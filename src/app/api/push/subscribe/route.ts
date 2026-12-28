import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  userId: z.string().optional().nullable(),
});

export async function POST(req: Request) {
  try {
    const parsed = subSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Subscription không hợp lệ" }, { status: 400 });
    }
    const { endpoint, keys, userId } = parsed.data;

    await prisma.pushSubscription.upsert({
      where: { endpoint },
      update: { p256dh: keys.p256dh, auth: keys.auth, userId: userId || null },
      create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userId: userId || null },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("POST /api/push/subscribe error:", error);
    return NextResponse.json({ error: "Không thể đăng ký thông báo đẩy" }, { status: 500 });
  }
}
