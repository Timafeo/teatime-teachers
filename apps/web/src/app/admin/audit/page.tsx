import { adminActions, getDb, identities } from "@teatime/db";
import { and, desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../lib/account-access";
import { isLocalDeployment } from "../../../lib/deployment";
import { getCurrentUser } from "../../../lib/session";

const words: Record<string, string> = {
  privilege_change: "Privilege change",
  membership_change: "Membership change",
  key_rotation: "Key rotation",
  tool_assignment: "Tool assignment",
  role_assignment: "Role assignment",
  access_change: "Access change",
};

export default async function AuditPage() {
  if (isLocalDeployment()) redirect("/admin");
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "teatime_admin") redirect("/dashboard");
  const rows = await getDb()
    .select({
      id: adminActions.id,
      action: adminActions.action,
      targetLabel: adminActions.targetLabel,
      beforeValue: adminActions.beforeValue,
      afterValue: adminActions.afterValue,
      createdAt: adminActions.createdAt,
      actor: identities.providerAccountId,
    })
    .from(adminActions)
    .innerJoin(identities, and(eq(identities.userId, adminActions.actorUserId), eq(identities.provider, "email")))
    .orderBy(desc(adminActions.createdAt))
    .limit(100);

  return (
    <main className="wide">
      <p className="eyebrow">Teatime admin</p>
      <h1>Audit trail</h1>
      {rows.length === 0 ? <p>No admin actions yet.</p> : null}
      <ul className="stack">
        {rows.map((row) => (
          <li className="card" key={row.id}>
            <p>{row.createdAt.toLocaleString("en-US", { timeZone: "UTC" })} UTC</p>
            <p>
              {row.actor} · {words[row.action] ?? row.action}
            </p>
            <p>{row.targetLabel}</p>
            {row.beforeValue || row.afterValue ? (
              <p>
                {row.beforeValue || "—"} → {row.afterValue || "—"}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
