import type { MetadataRoute } from "next";

// Served automatically by Next at /manifest.webmanifest.
// Makes the site installable as an app (Chrome/Edge "Install app",
// iOS Safari "Add to Home Screen").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TweetSnap",
    short_name: "TweetSnap",
    description:
      "Turn any tweet into a polished image in seconds. Export as PNG, PDF or MP4.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F3F4F6",
    theme_color: "#F3F4F6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
