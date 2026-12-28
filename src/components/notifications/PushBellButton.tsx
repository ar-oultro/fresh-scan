"use client";

import { useState } from "react";
import { Bell, BellRing } from "lucide-react";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushBellButton() {
  const [status, setStatus] = useState<"idle" | "subscribed" | "error">("idle");
  const [hint, setHint] = useState<string | null>(null);

  const handleSubscribe = async () => {
    setHint(null);
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setStatus("error");
      setHint("Trình duyệt chưa hỗ trợ Web Push (trên iPhone hãy thêm PWA ra Màn hình chính trước).");
      return;
    }

    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setStatus("error");
      setHint("Chưa cấu hình NEXT_PUBLIC_VAPID_PUBLIC_KEY trong .env.");
      return;
    }

    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setStatus("error");
        setHint("Bạn chưa cấp quyền thông báo cho trình duyệt.");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });

      if (res.ok) {
        setStatus("subscribed");
        setHint("Đã bật thông báo đẩy thành công!");
      } else {
        setStatus("error");
        setHint("Không thể lưu đăng ký thông báo.");
      }
    } catch {
      setStatus("error");
      setHint("Lỗi khi đăng ký Web Push.");
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleSubscribe}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
      >
        {status === "subscribed" ? (
          <BellRing className="w-4 h-4 text-emerald-600" />
        ) : (
          <Bell className="w-4 h-4 text-sky-600" />
        )}
        <span>{status === "subscribed" ? "Đã bật Push PWA" : "Bật thông báo đẩy"}</span>
      </button>
      {hint && <span className="text-[11px] text-slate-500 max-w-xs text-right">{hint}</span>}
    </div>
  );
}
