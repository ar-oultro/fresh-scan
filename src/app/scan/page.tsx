"use client";

import { useCallback, useEffect, useState } from "react";
import { Layers, RefreshCw, Snowflake, Trash2, WifiOff } from "lucide-react";
import { BarcodeScanner } from "@/components/scan/BarcodeScanner";
import { ProductScanCard } from "@/components/scan/ProductScanCard";
import { QuickCreateProductForm } from "@/components/scan/QuickCreateProductForm";
import type {
  FloorMapDto,
  ProductScanDto,
  ScanLookupResponse,
} from "@/components/scan/types";
import {
  cacheCatalogProducts,
  findOfflineProductByBarcode,
  getOfflineQueueCount,
  syncOfflineQueue,
} from "@/lib/offline-store";
import { cn, daysUntilExpiry, getExpiryBadge } from "@/lib/utils";

interface QueueItem {
  barcode: string;
  name: string;
  found: boolean;
  count: number;
  nearestExp: string | null;
  alertDaysBefore: number;
}

export default function ScanPage() {
  const [continuous, setContinuous] = useState(false);
  const [coldRoomMode, setColdRoomMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanLookupResponse | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [floorMap, setFloorMap] = useState<FloorMapDto | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshOfflineQueueCount = useCallback(async () => {
    try {
      const count = await getOfflineQueueCount();
      setOfflineQueueCount(count);
    } catch {
      // Ignore IndexedDB error
    }
  }, []);

  const handleSyncOffline = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await syncOfflineQueue();
      setOfflineQueueCount(res.remaining);
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/floor-map")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.map) {
          setFloorMap(d.map as FloorMapDto);
        }
      })
      .catch(() => {});

    getOfflineQueueCount()
      .then((count) => {
        if (!cancelled) {
          setOfflineQueueCount(count);
        }
      })
      .catch(() => {});

    const onOnline = () => {
      void handleSyncOffline();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [handleSyncOffline]);

  const pushToHistory = useCallback((typed: ScanLookupResponse) => {
    setQueue((prev) => {
      const existing = prev.find((i) => i.barcode === typed.barcode);
      const nearestExp = typed.product?.batches?.[0]?.expDate ?? null;
      const displayName = typed.product
        ? typed.product.name?.trim() || "Chưa đặt tên"
        : "Sản phẩm mới";

      if (existing) {
        return prev.map((i) =>
          i.barcode === typed.barcode
            ? { ...i, count: i.count + 1, nearestExp, name: displayName }
            : i
        );
      }

      return [
        {
          barcode: typed.barcode,
          name: displayName,
          found: typed.found,
          count: 1,
          nearestExp,
          alertDaysBefore: typed.product?.alertDaysBefore ?? 7,
        },
        ...prev,
      ].slice(0, 30);
    });
  }, []);

  const lookupBarcode = useCallback(
    async (barcode: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/scan/${encodeURIComponent(barcode)}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Lỗi tra cứu mã vạch");
          return;
        }
        const typed = data as ScanLookupResponse;
        setResult(typed);
        pushToHistory(typed);

        if (typed.product) {
          void cacheCatalogProducts([typed.product]).catch(() => {});
        }
      } catch {
        // Fallback IndexedDB Offline
        const offlineProduct =
          await findOfflineProductByBarcode<ProductScanDto>(barcode);
        if (offlineProduct) {
          const offlineResponse: ScanLookupResponse = {
            found: true,
            barcode,
            product: {
              ...offlineProduct,
              batches: Array.isArray(offlineProduct.batches)
                ? offlineProduct.batches
                : [],
            },
            customFields: [],
            handlingRules: [],
            suppliers: [],
            offline: true,
          };
          setResult(offlineResponse);
          pushToHistory(offlineResponse);
        } else {
          setError(
            "Không thể kết nối máy chủ và chưa có dữ liệu Offline cho mã vạch này."
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [pushToHistory]
  );

  const handleCreated = (product: ProductScanDto) => {
    void cacheCatalogProducts([product]).catch(() => {});
    setResult((prev) => (prev ? { ...prev, found: true, product } : null));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Header & Mode Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Quét mã PWA</h1>
          <p className="text-xs text-slate-500">
            Quét mã vạch chuẩn siêu thị → mở thẳng lô FEFO & thao tác 1 chạm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {offlineQueueCount > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncOffline()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-100 border border-amber-300 text-amber-900 hover:bg-amber-200"
            >
              <RefreshCw
                className={cn("w-3.5 h-3.5", syncing && "animate-spin")}
              />
              <span>Đồng bộ ({offlineQueueCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setContinuous((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
              continuous
                ? "bg-orange-600 border-orange-600 text-white"
                : "bg-white border-slate-200 text-slate-700"
            )}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{continuous ? "Quét liên tục: BẬT" : "Quét 1 lần"}</span>
          </button>

          <button
            type="button"
            onClick={() => setColdRoomMode((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
              coldRoomMode
                ? "bg-cyan-700 border-cyan-700 text-white"
                : "bg-white border-slate-200 text-slate-700"
            )}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span>Nút lớn</span>
          </button>
        </div>
      </div>

      {/* Scanner Box */}
      <BarcodeScanner
        continuous={continuous}
        coldRoomMode={coldRoomMode}
        onDetected={lookupBarcode}
      />

      {loading && (
        <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">
          Đang tra cứu sản phẩm...
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Scanned Product Details OR Quick Create */}
      {result &&
        !loading &&
        (result.found && result.product ? (
          <ProductScanCard
            key={result.product.id}
            product={result.product}
            customFields={result.customFields}
            handlingRules={result.handlingRules}
            floorMap={floorMap}
            coldRoomMode={coldRoomMode}
            isOffline={Boolean(result.offline)}
            onRefresh={() => lookupBarcode(result.barcode)}
            onQueueChanged={refreshOfflineQueueCount}
          />
        ) : (
          <QuickCreateProductForm
            key={result.barcode}
            barcode={result.barcode}
            customFields={result.customFields}
            handlingRules={result.handlingRules}
            suppliers={result.suppliers}
            mapBlocks={floorMap?.blocks ?? []}
            coldRoomMode={coldRoomMode}
            onCreated={handleCreated}
            onQueueChanged={refreshOfflineQueueCount}
          />
        ))}

      {/* Continuous Batch Scan Queue */}
      {queue.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Lịch sử vừa quét ({queue.length})
            </h2>
            <button
              type="button"
              onClick={() => setQueue([])}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xoá danh sách</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {queue.map((item) => {
              const badge = item.nearestExp
                ? getExpiryBadge(daysUntilExpiry(item.nearestExp), item.alertDaysBefore)
                : null;
              return (
                <button
                  key={item.barcode}
                  type="button"
                  onClick={() => lookupBarcode(item.barcode)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 rounded-lg px-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-sm text-slate-900 font-bold">
                      {item.barcode} {item.count > 1 && `(x${item.count})`}
                    </div>
                    <div className="text-xs font-medium text-slate-600 truncate">
                      {item.name}
                    </div>
                  </div>
                  {badge ? (
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0",
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 shrink-0">
                      {item.found ? "Chưa có lô" : "SP mới"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
