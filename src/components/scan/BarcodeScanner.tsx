"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BarcodeDetector, type BarcodeFormat } from "barcode-detector/ponyfill";
import { Camera, CameraOff, Flashlight, Search, ZoomIn } from "lucide-react";
import { cn } from "@/lib/utils";

export const DEFAULT_SUPERMARKET_FORMATS: BarcodeFormat[] = [
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "code_128",
  "itf",
  "qr_code",
];

interface BarcodeScannerProps {
  continuous: boolean;
  coldRoomMode: boolean;
  formats?: BarcodeFormat[];
  onDetected: (barcode: string) => void;
}

interface ExtendedCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
  focusMode?: string[];
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1250, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 200);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function BarcodeScanner({
  continuous,
  coldRoomMode,
  formats = DEFAULT_SUPERMARKET_FORMATS,
  onDetected,
}: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const detectorRef = useRef<BarcodeDetector | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectingRef = useRef(false);
  const lastDetectTsRef = useRef(0);
  const lastScanRef = useRef<{ code: string; time: number }>({
    code: "",
    time: 0,
  });

  const onDetectedRef = useRef(onDetected);
  const continuousRef = useRef(continuous);

  useEffect(() => {
    onDetectedRef.current = onDetected;
    continuousRef.current = continuous;
  }, [onDetected, continuous]);

  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{
    min: number;
    max: number;
    step: number;
  } | null>(null);
  const [zoomValue, setZoomValue] = useState(1);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    detectingRef.current = false;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }
    trackRef.current = null;

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }

    setIsScanning(false);
    setTorchOn(false);
    setTorchSupported(false);
    setZoomRange(null);
  }, []);

  const startDetectionLoop = useCallback(() => {
    const tick = (now: number) => {
      if (!streamRef.current || !videoRef.current || !detectorRef.current) {
        return;
      }

      if (
        !detectingRef.current &&
        now - lastDetectTsRef.current >= 80 &&
        videoRef.current.readyState >= 2 &&
        videoRef.current.videoWidth > 0
      ) {
        lastDetectTsRef.current = now;
        detectingRef.current = true;

        detectorRef.current
          .detect(videoRef.current)
          .then((barcodes) => {
            if (!streamRef.current || barcodes.length === 0) return;
            const raw = barcodes[0]?.rawValue?.trim();
            if (!raw) return;

            const ts = Date.now();
            if (
              raw === lastScanRef.current.code &&
              ts - lastScanRef.current.time < 2000
            ) {
              return;
            }

            lastScanRef.current = { code: raw, time: ts };
            navigator.vibrate?.(60);
            playBeep();
            onDetectedRef.current(raw);

            if (!continuousRef.current) {
              stopCamera();
            }
          })
          .catch(() => {
            // Ignore per-frame decode errors
          })
          .finally(() => {
            detectingRef.current = false;
          });
      }

      if (streamRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Trình duyệt không hỗ trợ Camera. Vui lòng mở bằng HTTPS trên Safari/Chrome."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0] ?? null;
      trackRef.current = videoTrack;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      detectorRef.current = new BarcodeDetector({ formats });

      if (videoTrack && typeof videoTrack.getCapabilities === "function") {
        const caps = videoTrack.getCapabilities() as ExtendedCapabilities;

        if (
          Array.isArray(caps.focusMode) &&
          caps.focusMode.includes("continuous")
        ) {
          try {
            await videoTrack.applyConstraints({
              advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
            });
          } catch {
            // Ignore focusMode constraint failure
          }
        }

        if (caps.torch) {
          setTorchSupported(true);
        }

        if (caps.zoom && caps.zoom.max > caps.zoom.min) {
          const minZ = Math.max(1, caps.zoom.min);
          const maxZ = Math.min(3, caps.zoom.max);
          if (maxZ > minZ) {
            setZoomRange({
              min: minZ,
              max: maxZ,
              step: caps.zoom.step || 0.1,
            });
            setZoomValue(minZ);
          }
        }
      }

      setIsScanning(true);
      startDetectionLoop();
    } catch (err) {
      stopCamera();
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể mở camera. Hãy cấp quyền camera hoặc dùng HTTPS trên iPhone.";
      setCameraError(msg);
    }
  };

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setCameraError("Thiết bị không cho phép bật đèn flash trực tiếp.");
    }
  };

  const handleZoomChange = async (nextZoom: number) => {
    setZoomValue(nextZoom);
    const track = trackRef.current;
    if (!track) return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: nextZoom } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore zoom constraint error
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    navigator.vibrate?.(60);
    playBeep();
    onDetected(code);
    setManualCode("");
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={isScanning ? stopCamera : startCamera}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors active:scale-[0.99]",
            coldRoomMode ? "py-4 text-base" : "py-3 text-sm",
            isScanning
              ? "bg-red-600 hover:bg-red-700 text-white"
              : "bg-orange-600 hover:bg-orange-700 text-white shadow-sm"
          )}
        >
          {isScanning ? (
            <CameraOff className="w-5 h-5" />
          ) : (
            <Camera className="w-5 h-5" />
          )}
          <span>{isScanning ? "Tắt Camera" : "Bật Camera quét mã"}</span>
        </button>

        {isScanning && torchSupported && (
          <button
            type="button"
            onClick={toggleTorch}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 px-4 rounded-xl border font-semibold transition-colors",
              coldRoomMode ? "py-4 text-base" : "py-3 text-sm",
              torchOn
                ? "bg-amber-400 border-amber-500 text-slate-950"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            )}
          >
            <Flashlight className="w-5 h-5" />
            <span>Flash</span>
          </button>
        )}
      </div>

      {/* Camera Viewport + FujiMart Orange Laser Viewfinder */}
      <div
        className={cn(
          "relative rounded-2xl overflow-hidden bg-slate-950 transition-all",
          isScanning ? "h-[260px] sm:h-[300px]" : "h-0"
        )}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="w-full h-full object-cover"
        />

        {isScanning && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {/* Darkened surround mask */}
            <div className="relative w-72 max-w-[82%] h-36 rounded-xl border border-orange-400/50 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
              {/* 4 FujiMart Orange Corner Brackets */}
              <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-orange-500 rounded-tl-lg" />
              <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-orange-500 rounded-tr-lg" />
              <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-orange-500 rounded-bl-lg" />
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-orange-500 rounded-br-lg" />

              {/* Laser Beam */}
              <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 bg-gradient-to-r from-transparent via-orange-500 to-transparent shadow-[0_0_12px_2px_rgba(249,115,22,0.9)] animate-pulse" />
            </div>

            <div className="absolute bottom-2.5 inset-x-0 text-center">
              <span className="px-2.5 py-1 rounded-full bg-black/60 text-[11px] font-medium text-orange-200">
                Đưa mã vạch vào khung cam FujiMart
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Hardware Zoom Slider (1x - 3x) */}
      {isScanning && zoomRange && (
        <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-orange-50 border border-orange-200">
          <ZoomIn className="w-4 h-4 text-orange-700 shrink-0" />
          <span className="text-xs font-semibold text-orange-900 shrink-0">
            Zoom {zoomValue.toFixed(1)}x
          </span>
          <input
            type="range"
            min={zoomRange.min}
            max={zoomRange.max}
            step={zoomRange.step}
            value={zoomValue}
            onChange={(e) => void handleZoomChange(Number(e.target.value))}
            className="w-full accent-orange-600"
          />
        </div>
      )}

      {cameraError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {cameraError}
        </div>
      )}

      {/* Manual / Barcode Gun Input */}
      <form onSubmit={handleManualSubmit} className="flex gap-2">
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Nhập tay hoặc dùng súng bắn mã vạch..."
          className={cn(
            "flex-1 rounded-xl border border-[#8c6239]/40 px-3.5 bg-orange-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500 font-mono",
            coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
          )}
        />
        <button
          type="submit"
          className={cn(
            "inline-flex items-center gap-1.5 px-5 rounded-xl bg-[#5c3a21] hover:bg-[#4a2e1a] text-white font-bold shadow-xs transition active:scale-95",
            coldRoomMode ? "py-3.5 text-base" : "py-2.5 text-sm"
          )}
        >
          <Search className="w-4 h-4 text-orange-400" />
          <span>Tìm mã</span>
        </button>
      </form>
    </div>
  );
}
