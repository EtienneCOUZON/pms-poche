"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const I = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  lots: <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  plus: <path d="M12 5v14M5 12h14" />,
  reg: <path d="M8 4h8M9 2h6v4H9zM6 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-1M8 11h8M8 15h5" />,
  menu: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
};

const Icon = ({ d }: { d: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export default function Tabs() {
  const p = usePathname();
  const on = (...prefixes: string[]) => prefixes.some((x) => (x === "/" ? p === "/" : p.startsWith(x)));
  return (
    <nav className="tabs" aria-label="Menu principal">
      <div className="tabs-in">
        <Link href="/" className={on("/") ? "tab on" : "tab"}>
          <Icon d={I.home} />
          Aujourd&apos;hui
        </Link>
        <Link href="/lots" className={on("/lots", "/ventes") ? "tab on" : "tab"}>
          <Icon d={I.lots} />
          Lots
        </Link>
        <Link href="/saisir" className="tab plus" aria-label="Nouvelle saisie">
          <span className="dot">
            <Icon d={I.plus} />
          </span>
          <span className="lbl">Saisir</span>
        </Link>
        <Link href="/controle" className={on("/controle") ? "tab on" : "tab"}>
          <Icon d={I.reg} />
          Registre
        </Link>
        <Link href="/menu" className={on("/menu", "/atelier", "/recettes", "/analyses", "/non-conformites", "/etiquettes", "/receptions", "/releves", "/fabrication", "/admin") ? "tab on" : "tab"}>
          <Icon d={I.menu} />
          Menu
        </Link>
      </div>
    </nav>
  );
}
