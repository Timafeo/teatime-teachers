import { connections, getDb, identities, subscriptions, users } from "@teatime/db";
import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canManageSchool, getAccountAccess, keyChoices, privilegeLabel } from "../../lib/account-access";
import { saltsForUser } from "../../lib/auth-request";
import { getCurrentUser } from "../../lib/session";
import { KeyManager, type StoredConnection } from "../keys/key-manager";
import { PasswordForm } from "../keys/password-form";
import { domainNotice, SchoolDomainForm } from "../school/domain-form";

const sections = [
  { id: "keys", label: "API keys" },
  { id: "account", label: "Account" },
  { id: "school", label: "School" },
] as const;

type Section = (typeof sections)[number]["id"];

function chosenSection(value: string | undefined): Section {
  if (value === "account" || value === "school" || value === "keys") return value;
  return "keys";
}

function schoolPlace(role: string | null) {
  if (role === "owner") return "School owner";
  if (role === "admin") return "School manager";
  if (role === "teacher") return "Teacher";
  return null;
}

function planLabel(status: string | null) {
  if (status === "active") return "The school plan is active.";
  if (status === "paused") return "The school plan is paused.";
  return null;
}

function MenuIcon({ section }: { section: Section }) {
  if (section === "keys") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M14.5 3a5.5 5.5 0 0 0-5.4 6.6L3 15.7V20h4.3l1.2-1.2h2.2L12 17.6v-2.2l1.1-1.1A5.5 5.5 0 1 0 14.5 3Zm1.6 4.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z"
        />
      </svg>
    );
  }
  if (section === "account") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5Z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3 3 8v2h18V8Zm-7 9h2v6H5Zm5 0h2v6h-2Zm5 0h2v6h-2ZM3 21h18v-2H3Z"
      />
    </svg>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string; domain?: string; joined?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const section = chosenSection(query.section);
  const [salts, access, choices, account] = await Promise.all([
    saltsForUser(user.id),
    getAccountAccess(user.id),
    keyChoices(user.id),
    getDb()
      .select({ name: users.displayName, email: identities.providerAccountId })
      .from(users)
      .innerJoin(identities, and(eq(identities.userId, users.id), eq(identities.provider, "email")))
      .where(eq(users.id, user.id))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);
  if (!salts || !access || !account) redirect("/login");
  const coveredProviders = choices.options.filter((option) => option.source === "school").map((option) => option.provider);
  const [plan] = access.schoolId
    ? await getDb()
        .select({ status: subscriptions.status })
        .from(subscriptions)
        .where(and(eq(subscriptions.organizationId, access.schoolId), eq(subscriptions.kind, "school_plan")))
        .orderBy(desc(subscriptions.createdAt))
        .limit(1)
    : [];

  const rows = await getDb()
    .select()
    .from(connections)
    .where(and(eq(connections.ownerType, "user"), eq(connections.ownerId, user.id), eq(connections.custody, "personal")))
    .orderBy(desc(connections.createdAt));

  const initialConnections: StoredConnection[] = rows.flatMap((row) => {
    const params = row.kdfParams as StoredConnection["kdfParams"] | null;
    if (!row.wrappedDek || !row.kdfSalt || !params) return [];
    return [
      {
        id: row.id,
        label: row.label,
        provider: row.provider,
        ciphertext: row.ciphertext,
        nonce: row.nonce,
        wrappedDek: row.wrappedDek,
        kdfSalt: row.kdfSalt,
        kdfParams: params,
      },
    ];
  });
  const place = schoolPlace(access.schoolRole);
  const planText = planLabel(plan?.status ?? null);

  return (
    <main className="tool-stage">
      <div className="wave-box tool-backdrop" style={{ background: "#1d4e89" }} aria-hidden="true">
        <div className="wave" />
        <div className="wave" />
        <div className="wave" />
      </div>
      <h1 className="tool-title">Settings</h1>
      <div className="settings-layout">
        <nav className="settings-menu" aria-label="Settings">
          {sections.map((item) => (
            <Link className={section === item.id ? "is-on" : undefined} href={`/settings?section=${item.id}`} key={item.id}>
              <MenuIcon section={item.id} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="tool-card settings-panel">
          {section === "account" ? (
            <>
              <section className="settings-block">
                <h2>Account</h2>
                <p>{account.name}</p>
                <p>{account.email}</p>
                <p>{privilegeLabel(access.privilege)}</p>
              </section>
              <section className="settings-block">
                <h2>Password</h2>
                <PasswordForm userId={user.id} loginSalt={salts.loginSalt} vaultSalt={salts.vaultSalt} connections={initialConnections} />
              </section>
            </>
          ) : null}
          {section === "school" ? (
            <section className="settings-block">
              <h2>School</h2>
              {access.schoolName ? (
                <>
                  <p>This account belongs to {access.schoolName}.</p>
                  {place ? <p>{place}</p> : null}
                  {access.subject ? <p>Subject: {access.subject}</p> : null}
                  {access.grade ? <p>Grade: {access.grade}</p> : null}
                  {planText ? <p>{planText}</p> : null}
                  {access.emailDomain ? <p>Teachers at {access.emailDomain} join this school.</p> : null}
                  {canManageSchool(access) ? (
                    <>
                      {domainNotice(query.domain, query.joined) ? (
                        <p className={query.domain === "saved" ? "notice" : "error"}>{domainNotice(query.domain, query.joined)}</p>
                      ) : null}
                      <SchoolDomainForm domain={access.emailDomain} returnTo="settings" />
                    </>
                  ) : null}
                </>
              ) : (
                <p>This account is not part of a school.</p>
              )}
            </section>
          ) : null}
          {section === "keys" ? (
            <section className="settings-block">
              <h2>API keys</h2>
              <p>A key is encrypted in this browser before it is saved. The server keeps a blob it cannot read.</p>
              <KeyManager
                userId={user.id}
                loginSalt={salts.loginSalt}
                vaultSalt={salts.vaultSalt}
                initialConnections={initialConnections}
                schoolName={access.schoolName}
                coveredProviders={coveredProviders}
              />
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
