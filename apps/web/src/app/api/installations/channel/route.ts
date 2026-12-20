import { isCentralDeployment } from "../../../../lib/deployment";
import { currentChannel, installationFromRequest } from "../../../../lib/installations";

export async function GET(request: Request) {
  if (!isCentralDeployment()) return Response.json({ error: "Not found" }, { status: 404 });
  const installation = await installationFromRequest(request);
  if (!installation) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const channel = await currentChannel();
  if (!channel) return Response.json({ error: "No published version" }, { status: 404 });
  return Response.json({
    channel: channel.channel,
    gitSha: channel.gitSha,
    imageDigest: channel.imageDigest,
    imageRef: channel.imageRef,
    publishedAt: channel.publishedAt.toISOString(),
  });
}
