"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useInstall } from "@/lib/install";
import InstallGuide from "@/components/InstallGuide";

const NEVER = "pms_install_never";
const CLOSED = "pms_install_closed";

/**
 * Bandeau « Passez sur mobile / Installer Mon PMS », affiché sur toutes les pages (connecté ou non),
 * sauf une fois l'appli installée. La croix le masque jusqu'à la prochaine visite ; la case « Ne plus afficher » pour de bon.
 */
export default function InstallPrompt() {
  const { ready, platform, standalone, canPrompt, installed, prompt } = useInstall();
  const [hidden, setHidden] = useState(true);
  const [host, setHost] = useState("");
  const pathname = usePathname();

  useEffect(() => {
    setHost(window.location.host);
    setHidden(localStorage.getItem(NEVER) === "1" || sessionStorage.getItem(CLOSED) === "1");
  }, []);

  // Pendant la mise en place du PMS, rien ne doit distraire de l'essentiel
  if (!ready || hidden || standalone || installed || pathname.startsWith("/demarrage")) return null;

  const mobile = platform !== "desktop";
  const close = () => {
    sessionStorage.setItem(CLOSED, "1");
    setHidden(true);
  };
  const never = () => {
    localStorage.setItem(NEVER, "1");
    setHidden(true);
  };

  return (
    <aside className="install no-print" aria-label={mobile ? "Installer l'application" : "Utiliser Mon PMS sur mobile"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={44} height={44} />
      <div className="tx">
        <b>{mobile ? "Installer Mon PMS sur ce téléphone" : "Passez sur mobile"}</b>
        <span>{canPrompt ? "Accès direct depuis l'écran d'accueil, même sans réseau." : <InstallGuide platform={platform} host={host} />}</span>
        <label className="never"><input type="checkbox" onChange={(e) => e.target.checked && never()} /> Ne plus afficher</label>
      </div>
      {canPrompt && <button className="btn small" type="button" onClick={() => prompt()}>Installer</button>}
      <button className="x" type="button" onClick={close} aria-label="Fermer">×</button>
    </aside>
  );
}
