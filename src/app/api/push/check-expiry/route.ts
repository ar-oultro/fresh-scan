import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { prisma } from "@/lib/prisma";
import { daysUntilExpiry, formatDate } from "@/lib/utils";

export async function GET() {
  return POST();
}

export async function POST() {
  try {
    const batches = await prisma.batch.findMany({
      where: { status: "ACTIVE" },
      include: { product: true, handlingRule: true },
      orderBy: { expDate: "asc" },
    });

    const expiring = batches.filter((b) => {
      const daysLeft = daysUntilExpiry(b.expDate);
      return daysLeft <= b.product.alertDaysBefore;
    });

    if (expiring.length === 0) {
      return NextResponse.json({ checked: batches.length, alertsCreated: 0, pushed: 0 });
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    let alertsCreated = 0;
    for (const b of expiring.slice(0, 20)) {
      const alreadyLogged = await prisma.notificationLog.findFirst({
        where: { batchId: b.id, createdAt: { gte: startOfToday } },
      });
      if (alreadyLogged) continue;

      const daysLeft = daysUntilExpiry(b.expDate);
      const statusText =
        daysLeft < 0
          ? `đã quá hạn ${Math.abs(daysLeft)} ngày`
          : daysLeft === 0
            ? "hết hạn hôm nay"
            : `còn ${daysLeft} ngày`;

      await prisma.notificationLog.create({
        data: {
          title: `Cận date: ${b.product.name}`,
          body: `Mã ${b.product.barcode} • HSD ${formatDate(b.expDate)} (${statusText}) • SL: ${b.quantity}`,
          type: "EXPIRY_WARNING",
          productId: b.productId,
          batchId: b.id,
        },
      });
      alertsCreated++;
    }

    // Send Web Push if VAPID keys are configured
    let pushed = 0;
    const pubKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || "mailto:admin@freshscan.local";

    if (pubKey && privKey) {
      webpush.setVapidDetails(subject, pubKey, privKey);
      const subs = await prisma.pushSubscription.findMany();
      const payload = JSON.stringify({
        title: `FreshScan: ${expiring.length} lô hàng cần chú ý HSD`,
        body: `Gần nhất: ${expiring[0].product.name} (HSD ${formatDate(expiring[0].expDate)})`,
        url: "/",
      });

      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
          pushed++;
        } catch {
          // Remove expired/invalid subscription
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      checked: batches.length,
      expiringCount: expiring.length,
      alertsCreated,
      pushed,
    });
  } catch (error) {
    console.error("POST /api/push/check-expiry error:", error);
    return NextResponse.json({ error: "Không thể quét cảnh báo HSD" }, { status: 500 });
  }
}
