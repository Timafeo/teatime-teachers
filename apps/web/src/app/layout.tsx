import type { ReactNode } from "react";

export const metadata = {
  title: "Teatime Teachers",
  description: "Tools for teachers, powered by keys they control.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "Georgia, serif", margin: "2rem", color: "#211c17" }}>
        {children}
      </body>
    </html>
  );
}
