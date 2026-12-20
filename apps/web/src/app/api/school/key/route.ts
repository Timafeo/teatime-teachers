import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { callEgress } from "../../../../lib/egress";
import {
  isServiceProvider,
  ollamaSchoolTarget,
  providerLabel,
  rewriteOllamaDockerHost,
} from "../../../../lib/providers";
import { getCurrentUser } from "../../../../lib/session";

function schoolSecret(form: FormData, provider: string) {
  if (provider === "ollama") {
    return ollamaSchoolTarget(String(form.get("ollamaHost") ?? ""), String(form.get("ollamaPort") ?? ""));
  }
  const schoolKey = String(form.get("schoolKey") ?? "").trim();
  if (!schoolKey) return null;
  return { endpoint: schoolKey, label: providerLabel(provider) };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const provider = String(form.get("provider") ?? "");
  if (!isServiceProvider(provider)) redirect("/school");
  const secret = schoolSecret(form, provider);
  if (!secret) redirect("/school");
  let key = secret.endpoint;
  let checked = await callEgress("/check", { key, provider });
  if (checked?.ok !== true && provider === "ollama") {
    const rewritten = rewriteOllamaDockerHost(key);
    if (rewritten && rewritten !== key) {
      const retry = await callEgress("/check", { key: rewritten, provider });
      if (retry?.ok === true) {
        checked = retry;
        key = rewritten;
      }
    }
  }
  if (!checked) redirect("/school?key=failed");
  if (checked.ok !== true) redirect("/school?key=rejected");
  const sealed = await callEgress("/seal", { key });
  const ciphertext = typeof sealed?.ciphertext === "string" ? sealed.ciphertext : "";
  const nonce = typeof sealed?.nonce === "string" ? sealed.nonce : "";
  if (!ciphertext || !nonce) redirect("/school?key=failed");
  const database = getDb();
  const [existing] = await database
    .select({ id: connections.id, keyVersion: connections.keyVersion })
    .from(connections)
    .where(
      and(
        eq(connections.ownerType, "organization"),
        eq(connections.ownerId, access.schoolId),
        eq(connections.custody, "school"),
        eq(connections.provider, provider),
      ),
    )
    .limit(1);
  if (existing) {
    await database
      .update(connections)
      .set({ ciphertext, nonce, label: secret.label, keyVersion: existing.keyVersion + 1 })
      .where(eq(connections.id, existing.id));
  } else {
    await database.insert(connections).values({
      ownerType: "organization",
      ownerId: access.schoolId,
      provider,
      label: secret.label,
      custody: "school",
      ciphertext,
      nonce,
      keyVersion: 1,
    });
  }
  await writeAudit({
    actorUserId: user.id,
    action: "key_rotation",
    targetLabel: `${secret.label} · ${access.schoolName ?? "School"}`,
    afterValue: "rotated",
  });
  redirect("/school?key=replaced");
}
