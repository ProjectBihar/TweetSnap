/**
 * Generates PWA / home-screen PNG icons from the TweetSnap logo.
 * Runs before `next build` (see package.json "build") so no binary
 * assets need to be committed — everything renders from the SVG below.
 *
 * Outputs:
 *   public/icons/icon-192.png          (any)
 *   public/icons/icon-512.png          (any)
 *   public/icons/icon-maskable-512.png (maskable, full-bleed background)
 *   public/apple-touch-icon.png        (180x180, opaque — iOS home screen)
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const OUT_ICONS = path.resolve("public/icons");
const OUT_PUBLIC = path.resolve("public");

// Camera artwork drawn on a 32x32 grid (same shapes as public/tweetsnap-logo.svg).
const ART = `
  <rect x="7" y="11" width="18" height="13" rx="3.5" fill="#0F1419"/>
  <path d="M12 11 L13 8.5 L19 8.5 L20 11" fill="#0F1419" stroke="none"/>
  <circle cx="16" cy="17.5" r="3.5" fill="#F3F4F6"/>
  <circle cx="16" cy="17.5" r="1.8" fill="#1D9BF0"/>
  <circle cx="21" cy="14" r="1" fill="#1D9BF0" opacity="0.6"/>`;

// Variant A — rounded-corner tile (matches the in-app logo look).
const rounded = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" rx="8" fill="#F3F4F6"/>${ART}</svg>`;

// Variant B — full-bleed square (maskable safe zone / iOS composites it as-is).
const fullBleed = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" fill="#F3F4F6"/>${ART}</svg>`;

async function render(svg, file, size) {
  await sharp(Buffer.from(svg)).png().toFile(file);
  console.log(`  wrote ${file} (${size}x${size})`);
}

await mkdir(OUT_ICONS, { recursive: true });
await render(rounded(192), path.join(OUT_ICONS, "icon-192.png"), 192);
await render(rounded(512), path.join(OUT_ICONS, "icon-512.png"), 512);
await render(fullBleed(512), path.join(OUT_ICONS, "icon-maskable-512.png"), 512);
await render(fullBleed(180), path.join(OUT_PUBLIC, "apple-touch-icon.png"), 180);
console.log("PWA icons generated.");
