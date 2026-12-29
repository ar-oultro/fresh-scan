import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const DEFAULT_ID = "default";

const patchSettingsSchema = z.object({
  storeName: z.string().trim().min(1, "Tên siêu thị không được để trống").max(120).optional(),
  branchName: z.string().trim().min(1, "Tên chi nhánh không được để trống").max(120).optional(),
  bgOpacity: z.coerce.number().min(0).max(1).optional(),
  bgBlur: z.coerce.number().int().min(0).max(32).optional(),
  buttonSize: z.enum(["normal", "large", "xl"]).optional(),
  coldRoomMode: z.boolean().optional(),
  defaultAlertDays: z.coerce.number().int().min(0).max(365).optional(),
  soundEnabled: z.boolean().optional(),
  vibrateEnabled: z.boolean().optional(),
  autoMergeSameExp: z.boolean().optional(),
  barcodeFormats: z.array(z.string().min(1)).optional(),
  disableAuth: z.boolean().optional(),
  extra: z.record(z.string(), z.unknown()).optional(),
});

export async function GET() {
  try {
    const setting = await prisma.appSetting.upsert({
      where: { id: DEFAULT_ID },
      update: {},
      create: { id: DEFAULT_ID },
    });
    return NextResponse.json({ setting });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Không thể tải cài đặt hệ thống" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = patchSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dữ liệu cài đặt không hợp lệ" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const dataPayload = {
      ...(d.storeName !== undefined ? { storeName: d.storeName } : {}),
      ...(d.branchName !== undefined ? { branchName: d.branchName } : {}),
      ...(d.bgOpacity !== undefined ? { bgOpacity: d.bgOpacity } : {}),
      ...(d.bgBlur !== undefined ? { bgBlur: d.bgBlur } : {}),
      ...(d.buttonSize !== undefined ? { buttonSize: d.buttonSize } : {}),
      ...(d.coldRoomMode !== undefined ? { coldRoomMode: d.coldRoomMode } : {}),
      ...(d.defaultAlertDays !== undefined ? { defaultAlertDays: d.defaultAlertDays } : {}),
      ...(d.soundEnabled !== undefined ? { soundEnabled: d.soundEnabled } : {}),
      ...(d.vibrateEnabled !== undefined ? { vibrateEnabled: d.vibrateEnabled } : {}),
      ...(d.autoMergeSameExp !== undefined ? { autoMergeSameExp: d.autoMergeSameExp } : {}),
      ...(d.barcodeFormats !== undefined ? { barcodeFormats: d.barcodeFormats } : {}),
      ...(d.disableAuth !== undefined ? { disableAuth: d.disableAuth } : {}),
      ...(d.extra !== undefined ? { extra: d.extra as object } : {}),
    };

    const setting = await prisma.appSetting.upsert({
      where: { id: DEFAULT_ID },
      update: dataPayload,
      create: {
        id: DEFAULT_ID,
        ...dataPayload,
      },
    });

    return NextResponse.json({ setting });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật cài đặt hệ thống" },
      { status: 500 }
    );
  }
}
