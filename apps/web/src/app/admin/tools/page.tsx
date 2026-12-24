import { getDb, organizationalTools, organizations, toolAssignments } from "@teatime/db";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getAccountAccess, listSchools } from "../../../lib/account-access";
import { isLocalDeployment } from "../../../lib/deployment";
import { getCurrentUser } from "../../../lib/session";

export default async function AdminToolsPage() {
  if (isLocalDeployment()) redirect("/admin");
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "teatime_admin") redirect("/dashboard");
  const [schools, tools] = await Promise.all([
    listSchools(),
    getDb()
      .select({
        id: organizationalTools.id,
        name: organizationalTools.name,
        school: organizations.name,
      })
      .from(organizationalTools)
      .innerJoin(organizations, eq(organizations.id, organizationalTools.organizationId))
      .orderBy(organizationalTools.name),
  ]);
  const assignments = await getDb()
    .select({
      id: toolAssignments.id,
      toolId: toolAssignments.toolId,
      subject: toolAssignments.subject,
      grade: toolAssignments.grade,
    })
    .from(toolAssignments);

  return (
    <main className="wide">
      <p className="eyebrow">Teatime admin</p>
      <h1>Organizational tools</h1>
      <p>These tools have a name only. The form designer is not part of this dashboard.</p>
      {schools.length === 0 ? <p>No school yet.</p> : null}
      <form action="/api/admin/tools" method="post" className="card">
        <input type="hidden" name="intent" value="create" />
        <label>
          Tool name
          <input name="name" minLength={2} maxLength={80} required />
        </label>
        <label>
          School
          <select name="schoolId" required>
            {schools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Add tool</button>
      </form>
      <ul className="stack">
        {tools.map((tool) => (
          <li className="card" key={tool.id}>
            <h2>{tool.name}</h2>
            <p>{tool.school}</p>
            <ul>
              {assignments
                .filter((item) => item.toolId === tool.id)
                .map((item) => (
                  <li key={item.id}>{[item.subject, item.grade].filter(Boolean).join(", ") || "Whole school"}</li>
                ))}
            </ul>
            <form action="/api/admin/tools" method="post">
              <input type="hidden" name="intent" value="assign" />
              <input type="hidden" name="toolId" value={tool.id} />
              <label>
                Subject, optional
                <input name="subject" maxLength={80} />
              </label>
              <label>
                Grade, optional
                <input name="grade" maxLength={40} />
              </label>
              <button type="submit">Assign</button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
