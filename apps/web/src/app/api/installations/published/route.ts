import { saveChannel, validDigest, validSha } from "../../../../lib/installations";
import { isCentralDeployment } from "../../../../lib/deployment";
import { readJsonObject } from "../../../../lib/auth-request";

export async function POST(request: Request) {
  if (!isCentralDeployment()) return Response.json({ error: "Not found" }, { status: 404 });
  const expected = process.env.PUBLISH_TOKEN ?? "";
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || token !== expected) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const body = await readJsonObject(request).catch(() => null);
  if (!body || body.channel !== "main" || !validSha(body.gitSha) || !validDigest(body.imageDigest)) {
    return Response.json({ error: "Bad publish report" }, { status: 400 });
  }
  await saveChannel(body.gitSha, body.imageDigest);
  return new Response(null, { status: 204 });
}
