import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../lib/session";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <main className="home">
      <p className="eyebrow">For teachers</p>
      <h1>The tools live here. The API key stays yours.</h1>
      <p className="lede">
        Teatime is a free place to run lesson, feedback, and classroom tools. You connect your own model key, and the
        request goes out from your browser.
      </p>
      <div className="actions">
        <Link className="button" href="/signup">
          Create account
        </Link>
        <Link className="button button-quiet" href="/login">
          Sign in
        </Link>
      </div>
      <ul className="points">
        <li>Teachers do not pay Teatime. Usage is billed by the provider on the key you supply.</li>
        <li>A personal key is encrypted before it is saved. The server cannot read it.</li>
        <li>A school will later be able to share one key with its teachers without placing that key on their computers.</li>
      </ul>
    </main>
  );
}
