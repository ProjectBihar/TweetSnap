import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { PwaRegister } from "@/components/pwa-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TweetSnap",
  description:
    "Turn any tweet into a polished image in seconds. Paste a tweet URL, edit, export as PNG/PDF/MP4. Zero cost, runs forever.",
  keywords: ["tweetsnap", "tweet", "twitter", "x.com", "screenshot", "png", "pdf", "mp4", "export"],
  authors: [{ name: "TweetSnap" }],
  applicationName: "TweetSnap",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TweetSnap",
  },
  icons: {
    icon: [
      { url: "/tweetsnap-logo.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "TweetSnap",
    description: "Turn any tweet into a polished image in seconds.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TweetSnap",
    description: "Turn any tweet into a polished image in seconds.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F3F4F6",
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
        <PwaRegister />
      </body>
    </html>
  );
}
