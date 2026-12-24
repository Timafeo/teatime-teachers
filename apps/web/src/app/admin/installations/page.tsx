import { redirect } from "next/navigation";
import { isCentralDeployment } from "../../../lib/deployment";
import { listInstallationStatus } from "../../../lib/installations";
import { getAccountAccess } from "../../../lib/account-access";
import { getCurrentUser } from "../../../lib/session";

function when(value: Date | null | undefined) {
  return value ? value.toISOString().replace("T", " ").slice(0, 19) + " UTC" : "None";
}

export default async function InstallationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!isCentralDeployment()) redirect("/dashboard");
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "teatime_admin") redirect("/dashboard");

  const params = await searchParams;
  const rows = await listInstallationStatus();

  return (
    <main className="wide">
      <p className="eyebrow">Teatime admin</p>
      <h1>Local installations</h1>
      <p>
        <a href="/admin">Accounts</a>
      </p>
      <p>A local school copy enrolls itself on first contact and then reports health and version here.</p>
      {params.error ? <p className="notice">That installation could not be registered.</p> : null}
      <form action="/api/admin/installations" method="post" className="card">
        <label>
          Installation name
          <input name="label" maxLength={80} required />
        </label>
        <button type="submit">Register installation</button>
      </form>
      {rows.length === 0 ? <p>No local installation is registered.</p> : null}
      <ul className="stack">
        {rows.map((row) => (
          <li className="card" key={row.installation.id}>
            <h2>{row.installation.label}</h2>
            <p>Identity: {row.installation.id}</p>
            <p>Last contact: {row.report ? when(row.report.receivedAt) : "No contact yet"}</p>
            {row.noRecentContact ? (
              <p>No recent report has arrived. This does not prove the application has crashed.</p>
            ) : null}
            {row.report ? (
              <>
                <p>Installed version: {row.report.appVersion}</p>
                <p>Digest: {row.report.imageDigest}</p>
                <p>{row.current ? "Running the latest published version." : "Not running the latest published version."}</p>
                <p>Application health: {row.report.appHealth}</p>
                <p>Updater health: {row.report.updaterHealth}</p>
                <p>Last successful update: {when(row.report.lastSuccessfulUpdateAt)}</p>
                <p>
                  Last failed update: {when(row.report.lastFailedUpdateAt)}
                  {row.report.lastFailedUpdateError ? ` — ${row.report.lastFailedUpdateError}` : ""}
                </p>
                {row.upToDate ? <p>This installation is online and running the latest published version.</p> : null}
                {row.recent && !row.current ? (
                  <p>This installation is online and is not running the latest published version.</p>
                ) : null}
                {row.failed ? <p>This installation is online and the last update failed.</p> : null}
                {row.recent && row.report.appHealth === "unhealthy" ? <p>The application is not healthy.</p> : null}
                {row.recent && row.report.appHealth === "unreachable" ? (
                  <p>The updater could not reach the application.</p>
                ) : null}
                {row.recent && row.report.updateInProgress ? <p>An update is running.</p> : null}
                {row.recent && row.report.updateAvailable && !row.report.updateInProgress ? (
                  <p>A newer published version is waiting to be installed.</p>
                ) : null}
                {row.recent && row.report.updaterHealth === "unhealthy" ? <p>The updater is not healthy.</p> : null}
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
