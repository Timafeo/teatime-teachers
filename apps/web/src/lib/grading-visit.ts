import type { Sheet } from "./grading-sheet";

export type GradingFile = { filename: string; dataUrl: string };

export type KeptPass = { sheet: Sheet; model: string };

export type GradingVisit = {
  userId: string;
  markScheme: GradingFile | null;
  sheet: Sheet | null;
  student: GradingFile | null;
  passCount: number;
  passes: KeptPass[];
  choices: Record<string, number>;
};

const databaseName = "teatime-grading";
const storeName = "visit";
const markerKey = "teatime-grading-open";
const refreshKey = "teatime-grading-refresh";

let lifetime = 0;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function finish(request: IDBRequest) {
  return new Promise<void>((resolve, reject) => {
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function clearGradingVisit() {
  sessionStorage.removeItem(markerKey);
  sessionStorage.removeItem(refreshKey);
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).clear();
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}

export async function loadGradingVisit(userId: string): Promise<GradingVisit | null> {
  const marker = sessionStorage.getItem(markerKey);
  if (marker !== userId) {
    await clearGradingVisit();
    sessionStorage.setItem(markerKey, userId);
    return null;
  }
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const request = transaction.objectStore(storeName).get(userId);
  const stored = await new Promise<GradingVisit | null>((resolve, reject) => {
    request.onsuccess = () => resolve((request.result as GradingVisit | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
  database.close();
  if (!stored || stored.userId !== userId) return null;
  return stored;
}

export async function saveGradingVisit(visit: GradingVisit) {
  sessionStorage.setItem(markerKey, visit.userId);
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  await finish(transaction.objectStore(storeName).put(visit, visit.userId));
  database.close();
}

export function bindGradingLifetime() {
  const mine = ++lifetime;
  const onLeave = () => sessionStorage.setItem(refreshKey, "1");
  window.addEventListener("beforeunload", onLeave);
  return () => {
    window.removeEventListener("beforeunload", onLeave);
    if (sessionStorage.getItem(refreshKey) === "1") {
      sessionStorage.removeItem(refreshKey);
      return;
    }
    window.setTimeout(() => {
      if (lifetime === mine) void clearGradingVisit();
    }, 0);
  };
}
