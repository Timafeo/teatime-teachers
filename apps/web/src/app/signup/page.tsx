import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";
import { SignUpForm } from "./signup-form";

export default async function SignUpPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main>
      <p className="eyebrow">Free for teachers</p>
      <h1>Create account</h1>
      <p>
        Already registered? <Link href="/login">Sign in</Link>
      </p>
      <SignUpForm />
    </main>
  );
}
