"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const I = {
  home: <path d="M8 4h8M9 2h6v4H9zM6 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-1M8 11h8M8 15h5" />,
  lots: <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  nc: <path d="M12 3 2.5 20h19zM12 10v4.5M12 17.5v.01" />,
  plan: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
};

const Icon = ({ d }: { d: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

/** Barre du bas : Mes relevés · Non-conformités · Mes lots · Mon plan (les pages d'origine restent joignables par leurs adresses) */
export default function Tabs({ openNC = 0 }: { openNC?: number }) {
  const p = usePathname();
  const on = (...prefixes: string[]) => prefixes.some((x) => (x === "/" ? p === "/" : p.startsWith(x)));
  return (
    <nav className="tabs" aria-label="Menu principal">
      <div className="tabs-in">
        <Link href="/" className={on("/", "/saisir", "/releves", "/temperature", "/nettoyage", "/mesures", "/analyses", "/historique", "/controle") ? "tab on" : "tab"}>
          <Icon d={I.home} />
          Mes relevés
        </Link>
        <Link href="/non-conformites" className={on("/non-conformites") ? "tab on" : "tab"}>
          <span className="ico">
            <Icon d={I.nc} />
            {openNC > 0 && <span className="badge" aria-label={`${openNC} ouverte${openNC > 1 ? "s" : ""}`}>{openNC}</span>}
          </span>
          Non-conformités
        </Link>
        <Link href="/lots" className={on("/lots", "/fabrication", "/entree", "/sortie", "/ventes", "/receptions", "/etiquettes") ? "tab on" : "tab"}>
          <Icon d={I.lots} />
          Mes lots
        </Link>
        <Link href="/plan" className={on("/plan", "/atelier", "/recettes", "/menu", "/admin") ? "tab on" : "tab"}>
          <Icon d={I.plan} />
          Mon plan
        </Link>
      </div>
    </nav>
  );
}
