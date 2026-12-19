import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import "./theme.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "NullTrace — Trace the unseen.",
  description:
    "A shared workspace for application security findings, remediation decisions and assessment reports.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
