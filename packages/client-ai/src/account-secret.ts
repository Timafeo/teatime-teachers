import { argon2id } from "hash-wasm";
import { KDF_PARAMS } from "./vault";

const LOGIN_CONTEXT = "teatime-login-v1";
const VAULT_CONTEXT = "teatime-vault-v1";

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

export function randomSalt() {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16)));
}

async function derive(context: string, password: string, salt: string) {
  const hash = await argon2id({
    password: `${context}\0${password}`,
    salt: base64UrlToBytes(salt),
    parallelism: KDF_PARAMS.parallelism,
    iterations: KDF_PARAMS.iterations,
    memorySize: KDF_PARAMS.memorySize,
    hashLength: KDF_PARAMS.hashLength,
    outputType: "binary",
  });
  return bytesToBase64Url(hash);
}

export function deriveLoginVerifier(password: string, salt: string) {
  return derive(LOGIN_CONTEXT, password, salt);
}

export function deriveVaultSecret(password: string, salt: string) {
  return derive(VAULT_CONTEXT, password, salt);
}
