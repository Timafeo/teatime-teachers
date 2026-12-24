import { redirect } from "next/navigation";
import { canManageSchool, getAccountAccess, hasTeatimeAdmin, listAccounts, listSchools, schoolProviders } from "../../lib/account-access";
import { isLocalDeployment } from "../../lib/deployment";
import { applicationReady, installedVersion } from "../../lib/local-status";
import { getCurrentUser } from "../../lib/session";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "teatime_admin") {
    if (await hasTeatimeAdmin()) redirect("/dashboard");
    return (
      <main>
        <p className="eyebrow">Teatime admin</p>
        <h1>Set up the first admin</h1>
        <p>No Teatime admin exists on this copy yet. Take that role with the account you are signed in as.</p>
        <form action="/api/admin/bootstrap" method="post">
          <button type="submit">Make this account the Teatime admin</button>
        </form>
      </main>
    );
  }

  if (isLocalDeployment()) {
    const [accounts, schools, ready, version, providers] = await Promise.all([
      listAccounts(),
      listSchools(),
      applicationReady(),
      installedVersion(),
      access.schoolId ? schoolProviders(access.schoolId) : Promise.resolve(new Set<string>()),
    ]);
    const school = schools[0] ?? null;
    const teachers = accounts.filter((account) => account.privilege === "teacher").length;

    return (
      <main>
        <p className="eyebrow">Local school copy</p>
        <h1>{school?.name || access.schoolName || "This school"}</h1>
        <p>This copy runs on the school machine for this school. It is not the public Teatime site, and it does not manage other installations.</p>
        <ul className="stack">
          <li className="card">
            <h2>Application</h2>
            <p>{ready ? "The application is running." : "The application could not reach its database."}</p>
            <p>Installed version: {version}</p>
          </li>
          <li className="card">
            <h2>School</h2>
            <p>{school ? `${school.name} is ${school.status === "active" ? "active" : "paused"}.` : "No school account is set up yet."}</p>
            <p>
              {teachers
                ? `${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}, including ${teachers} ${teachers === 1 ? "teacher" : "teachers"}.`
                : `${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}.`}
            </p>
            <p>{providers.size > 0 ? "A school key is set up." : "No school key is set up yet."}</p>
          </li>
        </ul>
        {canManageSchool(access) ? (
          <p>
            School keys, teachers, and tools are managed from the <a href="/school">School</a> menu.
          </p>
        ) : null}
      </main>
    );
  }

  const [accounts, schools] = await Promise.all([listAccounts(), listSchools()]);

  return (
    <main className="wide">
      <p className="eyebrow">Teatime admin</p>
      <h1>Accounts</h1>
      <p>
        <a href="/admin/audit">Audit trail</a> · <a href="/admin/tools">Organizational tools</a> ·{" "}
        <a href="/admin/installations">Local installations</a>
      </p>
      <ul className="stack">
        {accounts.map((account) => (
          <li className="card" key={account.id}>
            <h2>{account.email}</h2>
            <p>{account.displayName || "No name"}</p>
            <p>{account.schoolName || "No school"}</p>
            {account.id === user.id ? (
              <p>Teatime admin. This account keeps that privilege so the dashboard stays reachable.</p>
            ) : (
              <form action="/api/admin/privilege" method="post">
                <input type="hidden" name="accountId" value={account.id} />
                <label>
                  Privilege
                  <select name="privilege" defaultValue={account.privilege}>
                    <option value="teacher">Teacher</option>
                    <option value="school_manager">School manager</option>
                    <option value="teatime_admin">Teatime admin</option>
                  </select>
                </label>
                {account.schoolName ? null : (
                  <label>
                    School name, if you are making a school manager
                    <input name="schoolName" maxLength={80} />
                  </label>
                )}
                <button type="submit">Save privilege</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <h2>Organizational access</h2>
      <ul className="stack">
        {schools.map((school) => (
          <li className="card" key={school.id}>
            <h2>{school.name}</h2>
            <p>{school.status === "active" ? "Active" : "Paused"}</p>
            <form action="/api/admin/access" method="post">
              <input type="hidden" name="schoolId" value={school.id} />
              <input type="hidden" name="schoolName" value={school.name} />
              <input type="hidden" name="status" value={school.status === "active" ? "paused" : "active"} />
              <button type="submit">{school.status === "active" ? "Pause" : "Mark active"}</button>
            </form>
          </li>
        ))}
      </ul>
      <p className="notice">API keys are not shown on this dashboard.</p>
    </main>
  );
}
