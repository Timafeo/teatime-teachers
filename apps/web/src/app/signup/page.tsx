import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";

export default async function SignUpPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main>
      <p className="eyebrow">Create account</p>
      <h1>Who is this account for?</h1>
      <p>
        Already registered? <Link href="/login">Sign in</Link>
      </p>
      <div className="account-paths">
        <Link className="card path-card" href="/signup/teacher">
          <h2>Teacher account</h2>
          <p>For me.</p>
          <p>Free forever.</p>
        </Link>
        <Link className="card path-card" href="/signup/school">
          <h2>School account</h2>
          <p>I will manage multiple teacher accounts.</p>
          <p>Paid and free options.</p>
        </Link>
      </div>
    </main>
  );
}
