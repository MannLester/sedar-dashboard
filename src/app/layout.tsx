import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./sidebar.css";
import "./page-shell.css";

export const metadata: Metadata = {
  title: "Sedar Dashboard",
};

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap" });

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={jakarta.className}>{children}</body>
    </html>
  );
}
