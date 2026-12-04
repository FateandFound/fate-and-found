import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fate & Found — Thoughtfully Found, Beautifully Worn",
  description: "A considered edit of pre-loved fashion, timeless pieces and new discoveries.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
