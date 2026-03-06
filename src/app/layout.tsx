import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zepto Days Dashboard",
  description: "Live Zepto session dashboard with spend timelines, order history, and category analytics.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
