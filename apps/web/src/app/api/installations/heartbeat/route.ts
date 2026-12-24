import { getDb, localInstallationReports } from "@teatime/db";
import { eq } from "drizzle-orm";
import { readJsonObject } from "../../../../lib/auth-request";
import { isCentralDeployment } from "../../../../lib/deployment";
import { installationFromRequest, parseHeartbeat, rejectsInstallationSecrets } from "../../../../lib/installations";

export async function POST(request: Request) {
  if (!isCentralDeployment()) return Response.json({ error: "Not found" }, { status: 404 });
  const installation = await installationFromRequest(request);
  if (!installation) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const body = await readJsonObject(request).catch(() => null);
  if (!body || rejectsInstallationSecrets(body)) return Response.json({ error: "Bad report" }, { status: 400 });
  const parsed = parseHeartbeat(body);
  if (!parsed) return Response.json({ error: "Bad report" }, { status: 400 });

  const [existing] = await getDb()
    .select()
    .from(localInstallationReports)
    .where(eq(localInstallationReports.installationId, installation.id))
    .limit(1);
  if (existing && parsed.reportedAt <= existing.reportedAt) {
    return Response.json({ publicName: installation.publicName ?? "" });
  }

  const values = {
    installationId: installation.id,
    reportedAt: parsed.reportedAt,
    receivedAt: new Date(),
    deploymentMode: parsed.deploymentMode,
    appVersion: parsed.appVersion,
    imageDigest: parsed.imageDigest,
    appHealth: parsed.appHealth,
    updaterHealth: parsed.updaterHealth,
    updateAvailable: parsed.updateAvailable,
    updateInProgress: parsed.updateInProgress,
    lastSuccessfulUpdateAt: parsed.lastSuccessfulUpdateAt,
    lastFailedUpdateAt: parsed.lastFailedUpdateAt,
    lastFailedUpdateError: parsed.lastFailedUpdateError,
    lastSuccessfulHeartbeatAt: parsed.lastSuccessfulHeartbeatAt,
  };

  if (existing) {
    await getDb().update(localInstallationReports).set(values).where(eq(localInstallationReports.installationId, installation.id));
  } else {
    await getDb().insert(localInstallationReports).values(values);
  }
  return Response.json({ publicName: installation.publicName ?? "" });
}
