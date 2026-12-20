import { blankSheetFromValue, type MarkChoice, type Sheet } from "./grading-sheet";

export type GradingFile = { filename: string; dataUrl: string };

export type KeptPass = { sheet: Sheet; model: string };

export type GradingVisit = {
  userId: string;
  schemeHash: string | null;
  workHash: string | null;
  sheet: Sheet | null;
  passCount: number;
  passes: KeptPass[];
  choices: Record<string, MarkChoice>;
  schemeReading: string | null;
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

function asChoice(value: unknown): MarkChoice | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return { source: "pass", index: value };
  if (!value || typeof value !== "object") return null;
  const row = value as MarkChoice;
  if (row.source === "pass" && Number.isInteger(row.index) && row.index >= 0) return { source: "pass", index: row.index };
  if (row.source === "written" && typeof row.score === "number" && typeof row.justification === "string") {
    return { source: "written", score: row.score, justification: row.justification };
  }
  return null;
}

export function normalizeVisit(stored: unknown, userId: string): GradingVisit | null {
  if (!stored || typeof stored !== "object") return null;
  const row = stored as Record<string, unknown>;
  if (row.userId !== userId) return null;
  const sheet = blankSheetFromValue(row.sheet);
  const passes = Array.isArray(row.passes)
    ? row.passes.filter((item): item is KeptPass => {
        if (!item || typeof item !== "object") return false;
        const pass = item as KeptPass;
        return typeof pass.model === "string" && Boolean(pass.sheet) && Array.isArray(pass.sheet.questions);
      })
    : [];
  const choices: Record<string, MarkChoice> = {};
  if (row.choices && typeof row.choices === "object") {
    for (const [path, value] of Object.entries(row.choices as Record<string, unknown>)) {
      const choice = asChoice(value);
      if (choice) choices[path] = choice;
    }
  }
  return {
    userId,
    schemeHash: typeof row.schemeHash === "string" ? row.schemeHash : null,
    workHash: typeof row.workHash === "string" ? row.workHash : null,
    sheet,
    passCount: typeof row.passCount === "number" && row.passCount >= 1 && row.passCount <= 5 ? row.passCount : 3,
    passes,
    choices,
    schemeReading: typeof row.schemeReading === "string" && row.schemeReading.length <= 500_000 ? row.schemeReading : null,
  };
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
  return normalizeVisit(stored, userId);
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
