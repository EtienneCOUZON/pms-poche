"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";

/** Bouton ☰ de l'en-tête : ouvre le menu en plein écran, par-dessus tout. Se ferme au choix d'une page, avec × ou Échap. */
export default function MenuDrawer({ farm, children }: { farm: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Nouvelle page : le menu se referme
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("menu-open"); // pas de défilement de la page derrière
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("menu-open");
    };
  }, [open]);

  return (
    <>
      <button type="button" className="burger" aria-label="Ouvrir le menu" aria-expanded={open} aria-controls="menu-plein-ecran" onClick={() => setOpen(true)}>
        <span /><span /><span />
      </button>
      {open &&
        // Rendu directement dans <body> : l'en-tête (flou d'arrière-plan) empêcherait sinon le plein écran
        createPortal(
        <div
          id="menu-plein-ecran"
          className="drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onClick={(e) => {
            // Un lien vers la page déjà affichée ne change pas l'adresse : on ferme quand même
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          <div className="drawer-top">
            <span className="t">
              Menu
              <small>{farm}</small>
            </span>
            <button type="button" className="close" aria-label="Fermer le menu" onClick={() => setOpen(false)} autoFocus>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          </div>
          <div className="drawer-body">{children}</div>
        </div>,
          document.body,
        )}
    </>
  );
}
