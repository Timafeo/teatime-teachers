import { isCentralDeployment } from "../../../../lib/deployment";
import { readJsonObject } from "../../../../lib/auth-request";
import { createInstallation, parseEnroll, rejectsInstallationSecrets } from "../../../../lib/installations";

export async function POST(request: Request) {
  if (!isCentralDeployment()) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await readJsonObject(request).catch(() => null);
  if (!body || rejectsInstallationSecrets(body)) return Response.json({ error: "Bad report" }, { status: 400 });
  const parsed = parseEnroll(body);
  if (!parsed) return Response.json({ error: "Bad report" }, { status: 400 });
  const created = await createInstallation(parsed.label);
  return Response.json({ id: created.installation.id, credential: created.credential });
}
