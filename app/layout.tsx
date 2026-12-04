import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fate & Found — Pre-loved, Re-loved",
  description: "Discover pre-loved clothing, thoughtful op shopping and the Fate & Found community swap shop. Bring, swap and love.",
  openGraph: {
    title: "Fate & Found — Pre-loved, Re-loved",
    description: "Good clothes deserve another life. Discover Fate & Found.",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
