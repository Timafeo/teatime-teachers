"use client";

import { deriveLoginVerifier, deriveVaultSecret, rememberVaultSecret } from "@teatime/client-ai";
import { publicPath } from "./public-path";

export async function rememberAccountPassword(
  userId: string,
  password: string,
  loginSalt: string,
  vaultSalt: string,
) {
  const verifier = await deriveLoginVerifier(password, loginSalt);
  const secret = await deriveVaultSecret(password, vaultSalt);
  const response = await fetch(publicPath("/api/auth/confirm"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verifier }),
  });
  if (!response.ok) throw new Error("That password does not match this account.");
  await rememberVaultSecret(userId, secret);
  return secret;
}
