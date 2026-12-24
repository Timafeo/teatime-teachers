import type { ReactNode } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { KeyDock } from "../components/key-dock";
import { PublicPathBoot } from "../components/public-path-boot";
import { SiteNav } from "../components/site-nav";
import { publicPath } from "../lib/public-path";
import { getAccountAccess, keyChoices } from "../lib/account-access";
import { getCurrentUser } from "../lib/session";
import { SignOutButton } from "../components/sign-out-button";
import "./globals.css";

export const metadata = {
  title: "Teatime Teachers",
  description: "Tools for teachers, powered by keys they control.",
  icons: { icon: publicPath("/brand/teacup.png") },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const access = user ? await getAccountAccess(user.id) : null;
  const setupPending = access?.privilege === "school_manager" && access.setupComplete === false;
  if (setupPending) {
    const prefix = process.env.TEATIME_PUBLIC_PREFIX ?? "";
    const raw = (await headers()).get("x-pathname") ?? "";
    const path = prefix && (raw === prefix || raw.startsWith(`${prefix}/`)) ? raw.slice(prefix.length) || "/" : raw;
    if (path && path !== "/school/setup") redirect("/school/setup");
  }
  const choices = user && !setupPending ? await keyChoices(user.id) : null;

  return (
    <html lang="en">
      <body>
        <PublicPathBoot />
        <header className="site-header">
          <div className="site-header-inner">
            <Link className="wordmark" href={setupPending ? "/school/setup" : user ? "/dashboard" : "/"}>
              <img src={publicPath("/brand/teacup.png")} alt="" width={30} height={30} />
              Teatime Teachers
            </Link>
            <SiteNav>
              {user ? (
                setupPending ? (
                  <SignOutButton />
                ) : (
                  <>
                    <Link href="/dashboard">My Tools</Link>
                    <Link href="/chat">Chat</Link>
                    <Link href="/settings">Settings</Link>
                    {access?.privilege === "teatime_admin" ? <Link href="/admin">Admin</Link> : null}
                    {access?.privilege === "school_manager" ? <Link href="/school">School</Link> : null}
                    <SignOutButton />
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
