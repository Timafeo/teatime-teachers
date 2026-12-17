import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../lib/session";
import { SignUpForm } from "../signup-form";

export default async function SchoolSignUpPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main>
      <p className="eyebrow">School account</p>
      <h1>Create a school account</h1>
      <p>
        <Link href="/signup">Back to account types</Link>
      </p>
      <SignUpForm kind="school" />
    </main>
  );
}
