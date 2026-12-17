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
      <h1>One source of AI for every teacher</h1>
      <p>
        A school can give its teachers a shared source of AI, so each teacher does not have to bring a key.{" "}
        <Link href="/signup">Back to account types</Link>
      </p>
      <section className="card path-card">
        <h2>On a computer at the school</h2>
        <p>
          The school runs Teatime on a computer it already has. That copy is free. Teachers open the address of that
          computer. This website does not install that copy.
        </p>
      </section>
      <section className="card path-card">
        <h2>Teatime Teachers cloud</h2>
        <p className="price">$40 USD per month</p>
        <p>Unlimited teachers. The price is a preview and is not charged.</p>
        <SignUpForm kind="school" />
      </section>
    </main>
  );
}
