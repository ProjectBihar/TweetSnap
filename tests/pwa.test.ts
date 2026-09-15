import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import manifest from "../src/app/manifest";
import { extractTweetUrl } from "../src/lib/fetch/urls";

test("PWA manifest supports installation, shortcuts, and shared post URLs", () => {
  const appManifest = manifest();

  assert.equal(appManifest.id, "/");
  assert.equal(appManifest.start_url, "/");
  assert.equal(appManifest.scope, "/");
  assert.equal(appManifest.display, "standalone");
  assert.equal(appManifest.launch_handler?.client_mode, "navigate-existing");
  assert.ok(appManifest.icons?.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));
  assert.equal(appManifest.shortcuts?.[0]?.url, "/");
  assert.deepEqual(appManifest.share_target, {
    action: "/",
    method: "GET",
    enctype: "application/x-www-form-urlencoded",
    params: { title: "title", text: "text", url: "url" },
  });
});

test("shared text yields the first valid X/Twitter post URL", () => {
  assert.equal(
    extractTweetUrl("Look at this post https://x.com/jack/status/20?s=20"),
    "https://x.com/jack/status/20?s=20",
  );
  assert.equal(
    extractTweetUrl("Shared from Twitter: twitter.com/jack/status/20)."),
    "https://twitter.com/jack/status/20",
  );
  assert.equal(extractTweetUrl("https://example.com/not-a-post"), null);
});

test("service worker keeps updates controlled and dynamic content network-only", async () => {
  const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const installSection = source.slice(
    source.indexOf('self.addEventListener("install"'),
    source.indexOf('self.addEventListener("activate"'),
  );

  assert.doesNotMatch(installSection, /skipWaiting/);
  assert.match(source, /SKIP_WAITING/);
  assert.match(source, /CACHE_URLS/);
  assert.match(source, /MAX_RUNTIME_ENTRIES/);
  assert.match(source, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(source, /request\.headers\.has\("range"\)/);
});
