import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../lib/session";
import { SignUpForm } from "../signup-form";

export default async function TeacherSignUpPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main>
      <p className="eyebrow">Teacher account</p>
      <h1>Create your account</h1>
      <p>Free forever. You bring your own API key, and the request goes out from your browser.</p>
      <p>
        <Link href="/signup">Back to account types</Link>
      </p>
      <SignUpForm kind="teacher" />
    </main>
  );
}
