/**
 * IndexedDB catalog cache (menu, tables, reasons, settings) — Stage1 F10.
 */

const DB_NAME = "era_fb_offline";
const STORE = "catalog";
const DB_VERSION = 3;
const KEY = "snapshot";

export type CatalogSnapshot = {
  version: string;
  fetchedAt: string;
  categories: unknown[];
  tables: unknown[];
  reasons: unknown[];
  settings: Record<string, unknown>;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("actions")) {
        db.createObjectStore("actions", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "key" });
      }
    };
  });
}

export async function saveCatalogSnapshot(snapshot: CatalogSnapshot): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ key: KEY, ...snapshot });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCatalogSnapshot(): Promise<CatalogSnapshot | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => {
      const row = req.result as (CatalogSnapshot & { key?: string }) | undefined;
      if (!row) {
        resolve(null);
        return;
      }
      const { key: _k, ...rest } = row;
      resolve(rest as CatalogSnapshot);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function refreshCatalogSnapshotFromNetwork(): Promise<CatalogSnapshot | null> {
  try {
    const res = await fetch("/api/catalog/snapshot");
    if (!res.ok) return null;
    const data = (await res.json()) as CatalogSnapshot;
    if (!data?.version) return null;
    await saveCatalogSnapshot(data);
    return data;
  } catch {
    return loadCatalogSnapshot();
  }
}
