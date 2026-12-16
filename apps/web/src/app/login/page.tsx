import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main>
      <p className="eyebrow">Welcome back</p>
      <h1>Sign in</h1>
      <p>
        New here? <Link href="/signup">Create account</Link>
      </p>
      <LoginForm />
    </main>
  );
}
