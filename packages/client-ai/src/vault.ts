import { argon2id } from "hash-wasm";

export const KDF_PARAMS = {
  algorithm: "argon2id",
  memorySize: 19456,
  iterations: 2,
  parallelism: 1,
  hashLength: 32,
} as const;

export type SealedKey = {
  ciphertext: string;
  nonce: string;
  wrappedDek: string;
  kdfSalt: string;
  kdfParams: {
    algorithm: string;
    memorySize: number;
    iterations: number;
    parallelism: number;
    hashLength: number;
  };
};

export class VaultPasswordError extends Error {
  constructor() {
    super("The vault password could not open this key.");
    this.name = "VaultPasswordError";
  }
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function requireWebCrypto() {
  if (!crypto.subtle) {
    throw new Error("Saving a key needs a trusted address. Open this copy as http://localhost:3000 . Chrome will not lock a key on a LAN HTTP address.");
  }
}

async function deriveKek(password: string, salt: Uint8Array, params: SealedKey["kdfParams"]) {
  if (params.algorithm !== "argon2id") throw new VaultPasswordError();
  requireWebCrypto();
  const hash = await argon2id({
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: params.hashLength,
    outputType: "binary",
  });
  const keyBytes = new Uint8Array(hash.byteLength);
  keyBytes.set(hash);
  return crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function sealApiKey(apiKey: string, password: string): Promise<SealedKey> {
  requireWebCrypto();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const dekRaw = crypto.getRandomValues(new Uint8Array(32));
  const kek = await deriveKek(password, salt, KDF_PARAMS);
  const dek = await crypto.subtle.importKey("raw", dekRaw, "AES-GCM", false, ["encrypt"]);
  const keyNonce = crypto.getRandomValues(new Uint8Array(12));
  const dekNonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: keyNonce }, dek, new TextEncoder().encode(apiKey)),
  );
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: dekNonce }, kek, dekRaw));
  const wrappedDek = new Uint8Array(dekNonce.length + wrapped.length);
  wrappedDek.set(dekNonce, 0);
  wrappedDek.set(wrapped, dekNonce.length);

  return {
    ciphertext: bytesToBase64Url(ciphertext),
    nonce: bytesToBase64Url(keyNonce),
    wrappedDek: bytesToBase64Url(wrappedDek),
    kdfSalt: bytesToBase64Url(salt),
    kdfParams: KDF_PARAMS,
  };
}

export async function openApiKey(sealed: SealedKey, password: string) {
  try {
    const salt = base64UrlToBytes(sealed.kdfSalt);
    const kek = await deriveKek(password, salt, sealed.kdfParams);
    const wrappedDek = base64UrlToBytes(sealed.wrappedDek);
    const dekNonce = wrappedDek.slice(0, 12);
    const wrapped = wrappedDek.slice(12);
    const dekRaw = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: dekNonce }, kek, wrapped));
    const dek = await crypto.subtle.importKey("raw", dekRaw, "AES-GCM", false, ["decrypt"]);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64UrlToBytes(sealed.nonce) },
      dek,
      base64UrlToBytes(sealed.ciphertext),
    );
    return new TextDecoder().decode(plaintext);
  } catch (error) {
    if (error instanceof VaultPasswordError) throw error;
    throw new VaultPasswordError();
  }
}

const DB_NAME = "teatime-vault";
const STORE = "unlocks";

type UnlockRecord = {
  userId: string;
  deviceKey: CryptoKey;
  iv: string;
  wrappedSecret: string;
};

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (database.objectStoreNames.contains(STORE)) database.deleteObjectStore(STORE);
      database.createObjectStore(STORE, { keyPath: "userId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function requestToPromise<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRecord(userId: string) {
  const database = await openDatabase();
  const record = await requestToPromise(
    database.transaction(STORE).objectStore(STORE).get(userId) as IDBRequest<UnlockRecord | undefined>,
  );
  database.close();
  return record ?? null;
}

async function writeRecord(record: UnlockRecord) {
  const database = await openDatabase();
  await requestToPromise(database.transaction(STORE, "readwrite").objectStore(STORE).put(record));
  database.close();
}

export async function readRememberedVaultSecret(userId: string) {
  const record = await readRecord(userId);
  if (!record) return null;
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64UrlToBytes(record.iv) },
      record.deviceKey,
      base64UrlToBytes(record.wrappedSecret),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    return null;
  }
}

export async function rememberVaultSecret(userId: string, secret: string) {
  // Browsers hide crypto.subtle on plain HTTP. Sign-in can finish; the device lock waits for HTTPS.
  if (!crypto.subtle) return;
  const existing = await readRecord(userId);
  const deviceKey =
    existing?.deviceKey ??
    (await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, deviceKey, new TextEncoder().encode(secret)),
  );
  await writeRecord({
    userId,
    deviceKey,
    iv: bytesToBase64Url(iv),
    wrappedSecret: bytesToBase64Url(wrapped),
  });
}

export async function forgetVaultSecret(userId: string) {
  const database = await openDatabase();
  await requestToPromise(database.transaction(STORE, "readwrite").objectStore(STORE).delete(userId));
  database.close();
}
