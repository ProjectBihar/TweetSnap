import type { MetadataRoute } from "next";

// Served automatically by Next at /manifest.webmanifest.
// Makes the site installable as an app (Chrome/Edge "Install app",
// iOS Safari "Add to Home Screen").
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TweetSnap",
    short_name: "TweetSnap",
    description:
      "Turn any tweet into a polished image in seconds. Export as PNG, PDF or MP4.",
    start_url: "/",
    scope: "/",
    lang: "en",
    dir: "ltr",
    display: "standalone",
    orientation: "any",
    background_color: "#EAE6E0",
    theme_color: "#FFFFFF",
    categories: ["graphics_and_design", "photo", "productivity", "utilities"],
    prefer_related_applications: false,
    launch_handler: { client_mode: "navigate-existing" },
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
    shortcuts: [
      {
        name: "Create a TweetSnap",
        short_name: "New Snap",
        description: "Open TweetSnap and paste or share an X post URL.",
        url: "/",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    share_target: {
      action: "/",
      method: "GET",
      enctype: "application/x-www-form-urlencoded",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
