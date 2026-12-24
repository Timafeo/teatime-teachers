import { redirect } from "next/navigation";
import { getAccountAccess, privilegeLabel, schoolBlockedTools, schoolMembers, schoolProviders, schoolToolGrants } from "../../lib/account-access";
import { serviceProviders } from "../../lib/providers";
import { getCurrentUser } from "../../lib/session";
import { ensureSchoolToolDefaults } from "../../lib/school-defaults";
import { describeSchoolServices, readSchoolServices } from "../../lib/school-catalog";
import { SCHOOL_KEY_NOTICE, SCHOOL_OLLAMA_NOTICE } from "../../lib/key-copy";
import { managedTools } from "../../lib/tools";
import { publicPath } from "../../lib/public-path";
import { AccessSwitch } from "./access-switch";
import { domainNotice, SchoolDomainForm } from "./domain-form";
import { MemberTags } from "./member-tags";

export default async function SchoolPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string; member?: string; tag?: string; domain?: string; joined?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const access = await getAccountAccess(user.id);
  if (access?.privilege !== "school_manager" || !access.schoolId) redirect("/dashboard");
  if (access?.setupComplete === false) redirect("/school/setup");
  await ensureSchoolToolDefaults(access.schoolId);
  const [{ members, tags }, ready, grants, blocked, services] = await Promise.all([
    schoolMembers(access.schoolId),
    schoolProviders(access.schoolId),
    schoolToolGrants(access.schoolId),
    schoolBlockedTools(access.schoolId),
    readSchoolServices(access.schoolId),
  ]);
  const query = await searchParams;
  const domainMessage = domainNotice(query.domain, query.joined);

  return (
    <main className="wide">
      <p className="eyebrow">School manager</p>
      <h1>{access.schoolName}</h1>
      {domainMessage ? <p className={query.domain === "saved" ? "notice" : "error"}>{domainMessage}</p> : null}
      <SchoolDomainForm domain={access.emailDomain} returnTo="school" />
      {access.failStreak >= 3 ? <p className="notice">The organizational key is failing.</p> : null}
      {query.key === "replaced" ? <p className="notice">The key works. It is set up.</p> : null}
      {query.key === "checked" ? <p className="notice">The model list is up to date.</p> : null}
      {query.key === "check-failed" ? <p className="error">The model list could not be read.</p> : null}
      {query.key === "rejected" ? <p className="error">That key could not complete a test message, so it was not saved.</p> : null}
      {query.key === "failed" ? <p className="error">The key could not be saved.</p> : null}
      {query.member === "removed" ? <p className="notice">That person was removed from the school. Their account still exists.</p> : null}
      {query.tag === "invalid" ? <p className="error">A tag needs a name of 40 characters or fewer.</p> : null}
      <p>{SCHOOL_KEY_NOTICE}</p>
      {serviceProviders
        .filter((provider) => provider.baseUrl || provider.id === "ollama")
        .map((provider) => {
          const service = services.find((item) => item.provider === provider.id);
          const ollama = provider.id === "ollama";
          return (
            <section className="card" key={provider.id}>
              <form action={publicPath("/api/school/key")} method="post">
                <input type="hidden" name="provider" value={provider.id} />
                <p>{ready.has(provider.id) ? `${provider.label} is set up.` : `${provider.label} is not set up.`}</p>
                {ollama ? (
                  <>
                    <label>
                      IP address
                      <input name="ollamaHost" placeholder="192.168.1.20" autoComplete="off" required />
                    </label>
                    <label>
                      Port
                      <input name="ollamaPort" defaultValue="11434" inputMode="numeric" required />
                    </label>
                    <p>{SCHOOL_OLLAMA_NOTICE}</p>
                  </>
                ) : (
                  <label>
                    Replace {provider.label} key
                    <input name="schoolKey" type="password" autoComplete="off" required />
                  </label>
                )}
                <button type="submit">{ollama ? "Check and save Ollama" : `Check and save ${provider.label} key`}</button>
              </form>
              {service ? (
                <form action={publicPath("/api/school/key/check")} method="post">
                  <input type="hidden" name="provider" value={provider.id} />
                  <p>{describeSchoolServices(service)}</p>
                  <button type="submit">Check this key again</button>
                </form>
              ) : null}
            </section>
          );
        })}
      <form action={publicPath("/api/school/members")} method="post" className="card">
        <input type="hidden" name="intent" value="add" />
        <label>
          Add a teacher by email
          <input name="email" type="email" required />
        </label>
        <button type="submit">Add teacher</button>
      </form>
      <h2>People in this school</h2>
      <ul className="stack">
        {members.map((member) => (
          <li className="card" key={member.userId}>
            <h2>{member.email}</h2>
            <p>
              {member.displayName || "No name"} · {privilegeLabel(member.privilege)}
            </p>
            {member.privilege === "teacher" ? (
              <MemberTags userId={member.userId} email={member.email} tags={member.tags} schoolTags={tags} />
            ) : null}
            {member.userId === user.id ? (
              <p>This is your account, so it stays in the school.</p>
            ) : (
              <form action={publicPath("/api/school/members")} method="post">
                <input type="hidden" name="intent" value="remove" />
                <input type="hidden" name="userId" value={member.userId} />
                <input type="hidden" name="email" value={member.email} />
                <button type="submit">Remove from school</button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <h2>Tools</h2>
      <p>Allow a tool for every teacher, or restrict it to tags. Block turns it off for every teacher.</p>
      {managedTools.map((tool) => {
        const selected = new Set(grants.filter((grant) => grant.toolId === tool.id).map((grant) => grant.tagId));
        const names = tags.filter((tag) => selected.has(tag.id)).map((tag) => tag.name);
        const isBlocked = blocked.has(tool.id);
        const status = isBlocked
          ? "Blocked for every teacher."
          : names.length === 0
            ? "Allowed for every teacher."
            : `Allowed only for teachers tagged ${names.join(", ")}.`;
        return (
          <form action={publicPath("/api/school/tools")} method="post" className="card" key={tool.id}>
            <input type="hidden" name="toolId" value={tool.id} />
            <h2>{tool.name}</h2>
            <p>{tool.summary}</p>
            <div className="tool-rule">
              <AccessSwitch blocked={isBlocked} />
              <div className="tool-restrict">
                <p>Restrict this tool to the following:</p>
                {tags.length === 0 ? (
                  <p>No tags yet.</p>
                ) : (
                  <div className="tag-choices">
                    {tags.map((tag) => (
                      <label key={tag.id}>
                        <input type="checkbox" name="tagId" value={tag.id} defaultChecked={selected.has(tag.id)} />
                        {tag.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <p>{status}</p>
            <button type="submit">Save</button>
          </form>
        );
      })}
    </main>
  );
}
