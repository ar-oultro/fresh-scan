"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Flashlight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface BarcodeScannerProps {
  continuous: boolean;
  coldRoomMode: boolean;
  onDetected: (barcode: string) => void;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1100, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function BarcodeScanner({
  continuous,
  coldRoomMode,
  onDetected,
}: BarcodeScannerProps) {
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const [isScanning, setIsScanning] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");

  const stopCamera = async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // Ignore cleanup error
      }
      scannerRef.current = null;
    }
    setIsScanning(false);
    setTorchOn(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      await stopCamera();

      const qr = new Html5Qrcode("freshscan-reader", { verbose: false });
      scannerRef.current = qr;

      await qr.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 260, height: 150 },
          aspectRatio: 1.5,
        },
        (decodedText) => {
          const code = decodedText.trim();
          const now = Date.now();
          if (
            code === lastScanRef.current.code &&
            now - lastScanRef.current.time < 2200
          ) {
            return;
          }
          lastScanRef.current = { code, time: now };
          playBeep();
          onDetected(code);
          if (!continuous) {
            void stopCamera();
          }
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      setIsScanning(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể mở camera. Hãy cấp quyền camera hoặc dùng HTTPS trên iPhone.";
      setCameraError(msg);
      setIsScanning(false);
    }
  };

  const toggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance || !isScanning) return;
    try {
      const next = !torchOn;
      await instance.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setCameraError("Thiết bị này không hỗ trợ bật đèn flash trực tiếp trên trình duyệt.");
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    playBeep();
    onDetected(code);
    setManualCode("");
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={isScanning ? stopCamera : startCamera}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors",
            coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm",
            isScanning
              ? "bg-red-600 hover:bg-red-700 text-white"
              : "bg-sky-600 hover:bg-sky-700 text-white"
          )}
        >
          {isScanning ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
          <span>{isScanning ? "Tắt Camera" : "Bật Camera quét mã"}</span>
        </button>

        {isScanning && (
          <button
            type="button"
            onClick={toggleTorch}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border font-medium transition-colors",
              coldRoomMode ? "py-4 text-base" : "py-2.5 text-sm",
              torchOn
                ? "bg-amber-400 border-amber-500 text-slate-950"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            )}
          >
            <Flashlight className="w-5 h-5" />
            <span>Đèn</span>
          </button>
        )}
      </div>

      {/* Camera Viewport */}
      <div
        className={cn(
          "relative rounded-xl overflow-hidden bg-slate-950 transition-all",
          isScanning ? "min-h-[240px]" : "h-0"
        )}
      >
        <div id="freshscan-reader" className="w-full" />
      </div>

      {cameraError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {cameraError}
        </div>
      )}

      {/* Manual Barcode Fallback (works on desktop & foggy barcodes) */}
      <form onSubmit={handleManualSubmit} className="flex gap-2">
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Nhập tay hoặc quét bằng súng bắn mã vạch..."
          className={cn(
            "flex-1 rounded-xl border border-slate-300 px-3.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500",
            coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
          )}
        />
        <button
          type="submit"
          className={cn(
            "inline-flex items-center gap-1.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium",
            coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
          )}
        >
          <Search className="w-4 h-4" />
          <span>Tìm</span>
        </button>
      </form>
    </div>
  );
}
