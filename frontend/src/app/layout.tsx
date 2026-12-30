import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TenderLens — Verified AI Public Procurement",
  description:
    "An AI agent system that verifies every vendor claim on live public sources, and proves it.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
