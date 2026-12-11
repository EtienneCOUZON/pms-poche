"use client";

import { useEffect, useState } from "react";
import { useInstall } from "@/lib/install";
import InstallGuide from "@/components/InstallGuide";

/** Bouton du menu « Passer en mode application » : installe directement quand c'est possible, sinon explique comment faire */
export default function InstallButton() {
  const { ready, platform, standalone, canPrompt, installed, prompt } = useInstall();
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState("");
  useEffect(() => setHost(window.location.host), []);

  if (ready && (standalone || installed)) {
    return (
      <div className="appbtn on" role="status">
        <AppIcon />
        <span className="tx"><b>Mode application activé</b><small>Mon PMS est installé sur cet appareil.</small></span>
      </div>
    );
  }

  return (
    <div className="appwrap">
      <button
        type="button"
        className="appbtn"
        aria-expanded={open}
        onClick={async () => {
          if (canPrompt && (await prompt())) return;
          setOpen((o) => !o);
        }}
      >
        <AppIcon />
        <span className="tx"><b>Passer en mode application</b><small>Plein écran, accès direct, relevés sans réseau</small></span>
      </button>
      {open && (
        <p className="appguide">
          <InstallGuide platform={platform} host={host} />
        </p>
      )}
    </div>
  );
}

function AppIcon() {
  return (
    <span className="ic" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="6" y="2.5" width="12" height="19" rx="2.6" />
        <path d="M9.5 7h1.5M13 7h1.5M9.5 10.5h1.5M13 10.5h1.5M9.5 14h1.5M13 14h1.5M11 18.5h2" />
      </svg>
    </span>
  );
}
