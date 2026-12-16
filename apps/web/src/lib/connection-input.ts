import type { SealedKey } from "@teatime/client-ai";

const MAX_FIELD = 20000;

function textField(value: unknown) {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_FIELD;
}

export function readRewrappedKey(body: unknown): { id: string; sealed: SealedKey } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if (typeof record.id !== "string" || !/^[0-9a-f-]{36}$/i.test(record.id)) return null;
  const sealed = readSealedKey({ ...record, label: "key", provider: "openai" });
  if (!sealed) return null;
  return { id: record.id, sealed: sealed.sealed };
}

export function readSealedKey(body: unknown): { label: string; provider: "openai" | "grok" | "ollama"; sealed: SealedKey } | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  if ("apiKey" in record || "password" in record) return null;
  const label = typeof record.label === "string" ? record.label.trim() : "";
  if (label.length < 1 || label.length > 80) return null;
  if (record.provider !== "openai" && record.provider !== "grok" && record.provider !== "ollama") return null;
  const params = record.kdfParams;
  if (!params || typeof params !== "object") return null;
  const kdf = params as Record<string, unknown>;
  if (kdf.algorithm !== "argon2id") return null;
  if (
    !textField(record.ciphertext) ||
    !textField(record.nonce) ||
    !textField(record.wrappedDek) ||
    !textField(record.kdfSalt)
  ) {
    return null;
  }
  const memorySize = Number(kdf.memorySize);
  const iterations = Number(kdf.iterations);
  const parallelism = Number(kdf.parallelism);
  const hashLength = Number(kdf.hashLength);
  if (![memorySize, iterations, parallelism, hashLength].every((value) => Number.isFinite(value) && value > 0)) {
    return null;
  }
  return {
    label,
    provider: record.provider,
    sealed: {
      ciphertext: record.ciphertext as string,
      nonce: record.nonce as string,
      wrappedDek: record.wrappedDek as string,
      kdfSalt: record.kdfSalt as string,
      kdfParams: {
        algorithm: "argon2id",
        memorySize,
        iterations,
        parallelism,
        hashLength,
      },
    },
  };
}
