import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quorum",
  description:
    "AI-native corporate governance: entity graph, resolution drafting, document vault, realtime collab, filing-prep agent.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
