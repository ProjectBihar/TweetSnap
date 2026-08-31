import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TweetShot",
  description:
    "Turn any tweet into a polished image in seconds. Paste a tweet URL, edit, export as PNG/PDF/MP4. Zero cost, runs forever.",
  keywords: ["tweetshot", "tweet", "twitter", "x.com", "screenshot", "png", "pdf", "mp4", "export"],
  authors: [{ name: "TweetShot" }],
  icons: {
    icon: "/tweetshot-logo.svg",
  },
  openGraph: {
    title: "TweetShot",
    description: "Turn any tweet into a polished image in seconds.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TweetShot",
    description: "Turn any tweet into a polished image in seconds.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
