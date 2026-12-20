import { redirect } from "next/navigation";
import { getAccountAccess } from "../../../../lib/account-access";
import { isCentralDeployment } from "../../../../lib/deployment";
import { createInstallation } from "../../../../lib/installations";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  if (!isCentralDeployment()) redirect("/dashboard");
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  if (!user || access?.privilege !== "teatime_admin") redirect("/dashboard");
  const form = await request.formData();
  const label = String(form.get("label") ?? "").replace(/\s+/g, " ").trim();
  if (label.length < 1 || label.length > 80) redirect("/admin/installations?error=1");
  const created = await createInstallation(label);
  const html = `<!doctype html>
<html lang="en">
  <body>
    <main>
      <p>Teatime admin</p>
      <h1>New installation</h1>
      <p>Identity: ${created.installation.id}</p>
      <p>Credential: ${created.credential}</p>
      <p>Copy this credential now. It will not be shown again.</p>
      <p><a href="/admin/installations">Back to local installations</a></p>
    </main>
  </body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
