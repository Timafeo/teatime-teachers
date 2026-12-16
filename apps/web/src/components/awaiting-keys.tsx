import Link from "next/link";

export function AwaitingKeysNotice() {
  return (
    <p className="notice">
      Please speak to your local Teatime Teachers administrator about setting up AI calls via settings, or{" "}
      <Link href="/settings?section=keys">connect your own personal API keys</Link> to get started now.
    </p>
  );
}
