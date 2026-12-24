import { redirect } from "next/navigation";
import { isCentralDeployment } from "../../../lib/deployment";
import { listInstallationStatus } from "../../../lib/installations";
import { getAccountAccess } from "../../../lib/account-access";
import { getCurrentUser } from "../../../lib/session";
import { connectedTunnelIds } from "../../../lib/share-status";

function when(value: Date | null | undefined) {
  return value ? value.toISOString().replace("T", " ").slice(0, 19) + " UTC" : "None";
}

function shareNotice(code: string | undefined) {
  if (code === "saved") return "This school is shared at the address below.";
  if (code === "withdrawn") return "This school is no longer shared.";
  if (code === "health") return "A public name can be given only after this installation has checked in and is healthy.";
  if (code === "taken") return "That public name is already used by another installation.";
  if (code === "invalid") return "Use only letters, numbers, and hyphens, up to 40 characters.";
  if (code === "missing") return "That installation could not be shared.";
  return null;
}

export default async function InstallationsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; share?: string }>;
}) {
  if (!isCentralDeployment()) redirect("/dashboard");
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "teatime_admin") redirect("/dashboard");

  const params = await searchParams;
  const rows = await listInstallationStatus();
  const tunnels = await connectedTunnelIds();
  const notice = shareNotice(params.share);

  return (
    <main className="wide">
      <p className="eyebrow">Teatime admin</p>
      <h1>Local installations</h1>
      <p>
        <a href="/admin">Accounts</a>
      </p>
      <p>A local school copy enrolls itself on first contact and then reports health and version here.</p>
      {params.error ? <p className="notice">That installation could not be registered.</p> : null}
      {notice ? <p className="notice">{notice}</p> : null}
      <form action="/api/admin/installations" method="post" className="card">
        <label>
          Installation name
          <input name="label" maxLength={80} required />
        </label>
        <button type="submit">Register installation</button>
      </form>
      {rows.length === 0 ? <p>No local installation is registered.</p> : null}
      <ul className="stack">
        {rows.map((row) => {
          const tunnelUp = tunnels.has(row.installation.id);
          const serving = Boolean(row.named && row.healthyForShare && tunnelUp);
          return (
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
              {row.named ? (
                <>
                  <p>Public name: {row.installation.publicName}</p>
                  <p>
                    Shared address: <a href={row.shareAddress ?? "#"}>{row.shareAddress}</a>
                  </p>
                  {serving ? <p>The public address is serving this school.</p> : null}
                  {!serving && row.noRecentContact ? (
                    <p>The public address is paused because this installation has not reported recently.</p>
                  ) : null}
                  {!serving && !row.noRecentContact && row.report?.appHealth !== "healthy" ? (
                    <p>The public address is paused because the application is not healthy.</p>
                  ) : null}
                  {!serving && row.healthyForShare && !tunnelUp ? (
                    <p>The public address is paused because the school copy is not connected for public visits.</p>
                  ) : null}
                </>
              ) : (
                <p>This installation is not shared yet.</p>
              )}
              <form action="/api/admin/installations/share" method="post">
                <input type="hidden" name="installationId" value={row.installation.id} />
                <input type="hidden" name="action" value="assign" />
                <label>
                  Public name
                  <input name="publicName" maxLength={40} defaultValue={row.installation.publicName ?? ""} required />
                </label>
                <button type="submit">{row.named ? "Change public name" : "Share this school"}</button>
              </form>
              {row.named ? (
                <form action="/api/admin/installations/share" method="post">
                  <input type="hidden" name="installationId" value={row.installation.id} />
                  <input type="hidden" name="action" value="withdraw" />
                  <button type="submit">Stop sharing</button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
