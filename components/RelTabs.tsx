"use client";

import { useEffect, useRef, useState } from "react";

type Tab = { key: string; label: string; badge?: number; content: React.ReactNode };

/**
 * Onglets qui défilent à l'horizontale. Tous les contenus sont dans la page (utilisable hors ligne) :
 * on n'affiche que l'onglet choisi. L'onglet est gardé dans l'adresse (?onglet=…) pour revenir au bon endroit.
 */
export default function RelTabs({ tabs, initial }: { tabs: Tab[]; initial?: string }) {
  const [on, setOn] = useState(tabs.some((t) => t.key === initial) ? initial! : tabs[0].key);
  const bar = useRef<HTMLDivElement>(null);

  // Page servie depuis le cache hors ligne : l'onglet vient de l'adresse
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("onglet");
    if (q && q !== on && tabs.some((t) => t.key === q)) setOn(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bar.current?.querySelector<HTMLElement>(`[data-k="${on}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [on]);

  const pick = (k: string) => {
    setOn(k);
    const u = new URL(location.href);
    u.searchParams.set("onglet", k);
    u.searchParams.delete("ok");
    u.searchParams.delete("erreur");
    history.replaceState(history.state, "", u);
  };

  return (
    <>
      <div className="htabs" role="tablist" ref={bar}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            data-k={t.key}
            aria-selected={t.key === on}
            className={t.key === on ? "on" : ""}
            onClick={() => pick(t.key)}
          >
            {t.label}
            {!!t.badge && <span className="nb">{t.badge}</span>}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" hidden={t.key !== on}>
          {t.content}
        </div>
      ))}
    </>
  );
}
