import Link from "next/link";

export function AwaitingKeysNotice() {
  return (
    <p className="notice">
      Your school is registered with Teatime Teachers, but hasn't completed setting up a school-provided AI. Please
      speak with your local administrator or{" "}
      <Link href="/settings?section=keys">set up your own personal API keys</Link> to get started now.
    </p>
  );
}
