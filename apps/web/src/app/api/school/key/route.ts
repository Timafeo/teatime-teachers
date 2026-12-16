import { connections, getDb } from "@teatime/db";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { writeAudit } from "../../../../lib/audit";
import { callEgress } from "../../../../lib/egress";
import { isServiceProvider, providerLabel } from "../../../../lib/providers";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  const form = await request.formData();
  const provider = String(form.get("provider") ?? "");
  const schoolKey = String(form.get("schoolKey") ?? "").trim();
  if (!schoolKey || provider === "ollama" || !isServiceProvider(provider)) redirect("/school");
  const checked = await callEgress("/check", { key: schoolKey, provider });
  if (!checked) redirect("/school?key=failed");
  if (checked.ok !== true) redirect("/school?key=rejected");
  const sealed = await callEgress("/seal", { key: schoolKey });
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
      .set({ ciphertext, nonce, keyVersion: existing.keyVersion + 1 })
      .where(eq(connections.id, existing.id));
  } else {
    await database.insert(connections).values({
      ownerType: "organization",
      ownerId: access.schoolId,
      provider,
      label: providerLabel(provider),
      custody: "school",
      ciphertext,
      nonce,
      keyVersion: 1,
    });
  }
  await writeAudit({
    actorUserId: user.id,
    action: "key_rotation",
    targetLabel: `${providerLabel(provider)} · ${access.schoolName ?? "School"}`,
    afterValue: "rotated",
  });
  redirect("/school?key=replaced");
}
