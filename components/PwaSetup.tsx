"use client";

import { useEffect } from "react";

/** Mode « appli » : enregistre le service worker (production) et empêche le zoom au pincement et au double-toucher (iOS compris) */
export default function PwaSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const stop = (e: Event) => e.preventDefault();
    // iOS Safari ignore user-scalable=no : on bloque les gestes de pincement
    document.addEventListener("gesturestart", stop);
    document.addEventListener("gesturechange", stop);
    document.addEventListener("gestureend", stop);
    // Double-toucher rapide = zoom : on l'annule
    let last = 0;
    const dbl = (e: TouchEvent) => {
      const now = Date.now();
      if (now - last < 300) e.preventDefault();
      last = now;
    };
    document.addEventListener("touchend", dbl, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("gestureend", stop);
      document.removeEventListener("touchend", dbl);
    };
  }, []);
  return null;
}
