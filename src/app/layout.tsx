import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TweetSnap — Turn tweets into shareable PNG/PDF/MP4",
  description:
    "Paste any public X/Twitter post URL and get an editable, downloadable PNG, PDF, or MP4. Zero cost, runs forever, no API keys.",
  keywords: ["tweetsnap", "twitter", "x.com", "screenshot", "png", "pdf", "mp4", "export"],
  authors: [{ name: "TweetSnap" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "TweetSnap",
    description: "Turn tweets into shareable PNG/PDF/MP4 — $0 forever, no API keys.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TweetSnap",
    description: "Turn tweets into shareable PNG/PDF/MP4 — $0 forever, no API keys.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
