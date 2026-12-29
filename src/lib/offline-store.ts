const DB_NAME = "freshscan_offline_v1";
const DB_VERSION = 1;
const STORE_CATALOG = "catalog";
const STORE_QUEUE = "queue";

export interface OfflineActionInput {
  url: string;
  method: string;
  body?: unknown;
  label: string;
}

export interface OfflineQueueRecord extends OfflineActionInput {
  id?: number;
  createdAt: string;
}

export interface SyncOfflineResult {
  synced: number;
  failed: number;
  remaining: number;
}

function isIndexedDbSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error("IndexedDB không khả dụng"));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CATALOG)) {
        db.createObjectStore(STORE_CATALOG, { keyPath: "barcode" });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, {
          keyPath: "id",
          autoIncrement: true,
        });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Không thể mở cơ sở dữ liệu offline"));
  });
}

function hasBarcode(item: unknown): item is { barcode: string } {
  return (
    typeof item === "object" &&
    item !== null &&
    "barcode" in item &&
    typeof (item as { barcode?: unknown }).barcode === "string" &&
    (item as { barcode: string }).barcode.trim().length > 0
  );
}

export async function cacheCatalogProducts(products: unknown[]): Promise<void> {
  if (!isIndexedDbSupported() || !Array.isArray(products) || products.length === 0) {
    return;
  }

  const db = await openOfflineDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CATALOG, "readwrite");
      const store = tx.objectStore(STORE_CATALOG);

      for (const item of products) {
        if (hasBarcode(item)) {
          store.put({
            ...item,
            barcode: item.barcode.trim(),
            _cachedAt: new Date().toISOString(),
          });
        }
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Lỗi lưu cache sản phẩm offline"));
    });
  } finally {
    db.close();
  }
}

export async function findOfflineProductByBarcode<T = Record<string, unknown>>(
  barcode: string
): Promise<T | null> {
  if (!isIndexedDbSupported()) return null;
  const clean = barcode.trim();
  if (!clean) return null;

  const db = await openOfflineDb();
  try {
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CATALOG, "readonly");
      const store = tx.objectStore(STORE_CATALOG);
      const req = store.get(clean);

      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () =>
        reject(req.error ?? new Error("Lỗi đọc dữ liệu offline"));
    });
  } finally {
    db.close();
  }
}

export async function enqueueOfflineAction(
  action: OfflineActionInput
): Promise<number> {
  if (!isIndexedDbSupported()) {
    throw new Error("Trình duyệt không hỗ trợ lưu hàng đợi offline");
  }

  const db = await openOfflineDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const store = tx.objectStore(STORE_QUEUE);
      const record: OfflineQueueRecord = {
        ...action,
        createdAt: new Date().toISOString(),
      };
      const req = store.add(record);

      req.onsuccess = () => resolve(Number(req.result));
      req.onerror = () =>
        reject(req.error ?? new Error("Lỗi thêm thao tác vào hàng đợi offline"));
    });
  } finally {
    db.close();
  }
}

export async function getOfflineQueueCount(): Promise<number> {
  if (!isIndexedDbSupported()) return 0;

  const db = await openOfflineDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const store = tx.objectStore(STORE_QUEUE);
      const req = store.count();

      req.onsuccess = () => resolve(req.result);
      req.onerror = () =>
        reject(req.error ?? new Error("Lỗi đếm hàng đợi offline"));
    });
  } finally {
    db.close();
  }
}

async function getAllOfflineQueueRecords(
  db: IDBDatabase
): Promise<OfflineQueueRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readonly");
    const store = tx.objectStore(STORE_QUEUE);
    const req = store.getAll();

    req.onsuccess = () =>
      resolve((req.result as OfflineQueueRecord[] | undefined) ?? []);
    req.onerror = () =>
      reject(req.error ?? new Error("Lỗi đọc hàng đợi offline"));
  });
}

async function deleteOfflineQueueRecord(
  db: IDBDatabase,
  id: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    const store = tx.objectStore(STORE_QUEUE);
    const req = store.delete(id);

    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(req.error ?? new Error("Lỗi xoá mục đã đồng bộ"));
  });
}

export async function syncOfflineQueue(): Promise<SyncOfflineResult> {
  if (!isIndexedDbSupported()) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  const db = await openOfflineDb();
  let synced = 0;
  let failed = 0;

  try {
    const records = await getAllOfflineQueueRecords(db);
    for (const item of records) {
      if (item.id === undefined) continue;
      try {
        const res = await fetch(item.url, {
          method: item.method,
          headers:
            item.body !== undefined
              ? { "Content-Type": "application/json" }
              : undefined,
          body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
        });

        if (res.ok || (res.status >= 400 && res.status < 500)) {
          // 2xx: đã đồng bộ; 4xx: dữ liệu không hợp lệ/đã tồn tại -> bỏ khỏi queue để tránh kẹt vĩnh viễn
          await deleteOfflineQueueRecord(db, item.id);
          if (res.ok) synced += 1;
          else failed += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }
    }

    const remaining = await getOfflineQueueCount();
    return { synced, failed, remaining };
  } finally {
    db.close();
  }
}
