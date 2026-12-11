"use client";

import { useEffect, useState } from "react";

/**
 * Installation en mode application (PWA).
 * L'évènement « beforeinstallprompt » (Android, Chrome, Edge) est capturé une seule fois pour toute l'appli :
 * le bandeau et le bouton du menu s'en servent tous les deux.
 */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: BIPEvent | null = null;
let installed = false;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // on propose notre propre bouton à la place du bandeau du navigateur
    deferred = e as BIPEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
}

export type Platform = "ios" | "android" | "desktop";
export type InstallState = { ready: boolean; platform: Platform; standalone: boolean; canPrompt: boolean; installed: boolean };

export function useInstall() {
  const [, tick] = useState(0);
  const [env, setEnv] = useState<{ ready: boolean; platform: Platform; standalone: boolean }>({ ready: false, platform: "desktop", standalone: false });
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    subs.add(f);
    const ua = navigator.userAgent;
    const android = /android/i.test(ua);
    // iPad récents : se présentent comme un Mac, mais tactiles
    const ios = !android && (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setEnv({ ready: true, platform: ios ? "ios" : android ? "android" : "desktop", standalone });
    return () => {
      subs.delete(f);
    };
  }, []);

  const prompt = async (): Promise<boolean> => {
    if (!deferred) return false;
    const e = deferred;
    await e.prompt();
    const r = await e.userChoice;
    deferred = null;
    notify();
    return r.outcome === "accepted";
  };

  const state: InstallState = { ...env, canPrompt: !!deferred, installed };
  return { ...state, prompt };
}
