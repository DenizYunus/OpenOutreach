import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpenOutreach Console",
  description: "Local operator console for OpenOutreach",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
