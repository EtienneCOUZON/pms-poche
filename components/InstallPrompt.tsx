"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const KEY = "pms_install_dismissed";
const SNOOZE_DAYS = 14;

/** Bandeau « Installer Mon PMS » : bouton direct sur Android, mini-guide sur iPhone et iPad. Masqué une fois installée ou refusée (14 jours). */
export default function InstallPrompt() {
  const [event, setEvent] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const at = Number(localStorage.getItem(KEY) || 0);
    if (at && Date.now() - at < SNOOZE_DAYS * 86400000) return;

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos) {
      setIos(true);
      setShow(true);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault(); // on affiche notre bandeau à la place de celui du navigateur
      setEvent(e as BIPEvent);
      setShow(true);
    };
    const onInstalled = () => setShow(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const close = () => {
    localStorage.setItem(KEY, String(Date.now()));
    setShow(false);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const r = await event.userChoice;
    if (r.outcome === "dismissed") localStorage.setItem(KEY, String(Date.now()));
    setEvent(null);
    setShow(false);
  };

  // Pas de bandeau pendant la mise en place du PMS ni sur les pages de connexion
  if (!show || pathname.startsWith("/demarrage") || pathname.startsWith("/connexion")) return null;
  return (
    <aside className="install no-print" role="dialog" aria-label="Installer l'application">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} />
      <div className="tx">
        <b>Installer Mon PMS</b>
        {ios && !event ? (
          <span>
            Touchez <b>Partager</b> <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: "-2px" }}><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>, puis <b>Sur l&apos;écran d&apos;accueil</b>.
          </span>
        ) : (
          <span>Accès direct depuis votre écran d&apos;accueil, en plein écran.</span>
        )}
      </div>
      {event && <button className="btn small" type="button" onClick={install}>Installer</button>}
      <button className="x" type="button" onClick={close} aria-label="Fermer">×</button>
    </aside>
  );
}
