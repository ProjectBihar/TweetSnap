"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const UPDATE_INTERVAL_MS = 60 * 60 * 1000;
const UPDATE_TOAST_ID = "tweetsnap-pwa-update";
const OFFLINE_TOAST_ID = "tweetsnap-offline";

function cacheLoadedAppAssets(worker: ServiceWorker | null) {
  if (!worker) return;

  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((value) => {
      try {
        const url = new URL(value);
        return url.origin === window.location.origin
          && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/"));
      } catch {
        return false;
      }
    });

  worker.postMessage({ type: "CACHE_URLS", urls: [...new Set(urls)] });
}

/**
 * Registers TweetSnap's worker after first paint, warms its offline cache, and
 * activates updates only when the user chooses to refresh. That avoids mixing
 * two app versions while somebody is editing or exporting a card.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    let disposed = false;
    let reloadForUpdate = false;
    let registration: ServiceWorkerRegistration | null = null;
    let lastUpdateCheck = 0;
    let wasOffline = !navigator.onLine;
    let idleId: number | null = null;
    let registrationTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let offlineToastTimeoutId: ReturnType<typeof setTimeout> | null = null;

    const offerUpdate = (worker: ServiceWorker) => {
      toast("A TweetSnap update is ready", {
        id: UPDATE_TOAST_ID,
        description: "Refresh when convenient to use the newest version.",
        duration: Infinity,
        action: {
          label: "Refresh",
          onClick: () => {
            reloadForUpdate = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    };

    const watchInstallingWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (!disposed && worker.state === "installed" && navigator.serviceWorker.controller) {
          offerUpdate(worker);
        }
      });
    };

    const checkForUpdate = () => {
      if (!registration || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastUpdateCheck < UPDATE_INTERVAL_MS) return;
      lastUpdateCheck = now;
      void registration.update().catch(() => {});
    };

    const onControllerChange = () => {
      if (reloadForUpdate) window.location.reload();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };
    const onOffline = () => {
      wasOffline = true;
      toast.warning("You’re offline", {
        id: OFFLINE_TOAST_ID,
        description: "Editing still works. Loading new posts needs a connection.",
        duration: 5000,
      });
    };
    const onOnline = () => {
      if (wasOffline) {
        toast.success("Back online", { id: OFFLINE_TOAST_ID, duration: 2500 });
        wasOffline = false;
      }
      checkForUpdate();
    };

    const register = async () => {
      try {
        const nextRegistration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (disposed) return;

        registration = nextRegistration;
        lastUpdateCheck = Date.now();

        if (registration.waiting) offerUpdate(registration.waiting);
        registration.addEventListener("updatefound", () => {
          watchInstallingWorker(registration?.installing ?? null);
        });

        const readyRegistration = await navigator.serviceWorker.ready;
        if (!disposed) {
          cacheLoadedAppAssets(readyRegistration.active ?? navigator.serviceWorker.controller);
        }
      } catch {
        // PWA support is progressive enhancement; the web app remains usable.
      }
    };

    const scheduleRegistration = () => {
      if ("requestIdleCallback" in window) {
        idleId = window.requestIdleCallback(() => void register(), { timeout: 2000 });
      } else {
        registrationTimeoutId = globalThis.setTimeout(() => void register(), 0);
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if (!navigator.onLine) offlineToastTimeoutId = globalThis.setTimeout(onOffline, 1000);
    if (document.readyState === "complete") scheduleRegistration();
    else window.addEventListener("load", scheduleRegistration, { once: true });

    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("load", scheduleRegistration);
      if (idleId !== null) window.cancelIdleCallback(idleId);
      if (registrationTimeoutId !== null) globalThis.clearTimeout(registrationTimeoutId);
      if (offlineToastTimeoutId !== null) globalThis.clearTimeout(offlineToastTimeoutId);
    };
  }, []);

  return null;
}
