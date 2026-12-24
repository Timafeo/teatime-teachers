import { publicPath } from "../../lib/public-path";

export function SchoolDomainForm({
  domain,
  returnTo,
}: {
  domain: string | null;
  returnTo: "school" | "settings";
}) {
  return (
    <form action={publicPath("/api/school/domain")} method="post" className="card">
      <input type="hidden" name="return" value={returnTo} />
      <h2>School email domain</h2>
      <p>
        Teachers whose email address ends with this domain join the school and can use the school AI. New signups with
        that domain join too. This server does not send email, so the address is trusted as typed.
      </p>
      {domain ? <p>Current domain: {domain}</p> : <p>No domain is set yet.</p>}
      <label>
        Domain
        <input name="domain" defaultValue={domain ?? ""} placeholder="school.edu" autoComplete="off" required />
      </label>
      <button type="submit">Save domain</button>
    </form>
  );
}

export function domainNotice(status: string | undefined, joined: string | undefined) {
  if (status === "saved") {
    const count = Number(joined);
    const people = Number.isInteger(count) && count > 0 ? ` ${count} existing ${count === 1 ? "account was" : "accounts were"} added.` : "";
    return `The domain is saved.${people}`;
  }
  if (status === "taken") return "Another school already uses that domain.";
  if (status === "invalid") return "Use the school's own domain, such as school.edu. Public email domains are not accepted.";
  return null;
}
