import type { ReactNode } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { KeyDock } from "../components/key-dock";
import { SiteNav } from "../components/site-nav";
import { getAccountAccess, keyChoices } from "../lib/account-access";
import { getCurrentUser } from "../lib/session";
import { logOut } from "./actions";
import "./globals.css";

export const metadata = {
  title: "Teatime Teachers",
  description: "Tools for teachers, powered by keys they control.",
  icons: { icon: "/brand/teacup.png" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  const setupPending = access?.privilege === "school_manager" && access.setupComplete === false;
  if (setupPending) {
    const path = (await headers()).get("x-pathname") ?? "";
    if (path && path !== "/school/setup") redirect("/school/setup");
  }
  const choices = user && !setupPending ? await keyChoices(user.id) : null;

  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link className="wordmark" href={setupPending ? "/school/setup" : user ? "/dashboard" : "/"}>
              <img src="/brand/teacup.png" alt="" width={30} height={30} />
              Teatime Teachers
            </Link>
            <SiteNav>
              {user ? (
                setupPending ? (
                  <form action={logOut}>
                    <button type="submit">Sign out</button>
                  </form>
                ) : (
                  <>
                    <Link href="/dashboard">My Tools</Link>
                    <Link href="/chat">Chat</Link>
                    <Link href="/settings">Settings</Link>
                    {access?.privilege === "teatime_admin" ? <Link href="/admin">Admin</Link> : null}
                    {access?.privilege === "school_manager" ? <Link href="/school">School</Link> : null}
                    <form action={logOut}>
                      <button type="submit">Sign out</button>
                    </form>
                  </>
                )
              ) : (
                <>
                  <Link href="/login">Sign in</Link>
                  <Link href="/signup">Create account</Link>
                </>
              )}
            </SiteNav>
          </div>
        </header>
        {choices ? (
          <KeyDock options={choices.options} selectedId={choices.selectedId}>
            {children}
          </KeyDock>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
