"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Liste d'encadrés modifiable : une croix pour retirer un encadré, « + Ajouter » pour en créer un vide.
 * Les encadrés sont rendus par le serveur ; les champs ont des noms répétés (ex. eq_name), lus dans l'ordre à l'envoi.
 */
export default function DynList({ items, blank, add }: { items: React.ReactNode[]; blank: React.ReactNode; add: string }) {
  const next = useRef(items.length);
  const [rows, setRows] = useState(() => items.map((node, i) => ({ id: i, node })));
  const added = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // Nouvel encadré : on place le curseur dans son premier champ
  useEffect(() => {
    if (added.current === null) return;
    const el = box.current?.querySelector<HTMLElement>(`[data-id="${added.current}"] input:not([type=hidden])`);
    el?.focus();
    added.current = null;
  }, [rows]);

  return (
    <div ref={box}>
      {rows.map((r) => (
        <div key={r.id} data-id={r.id} className="vrow">
          <button type="button" className="vx" aria-label="Retirer" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          </button>
          {r.node}
        </div>
      ))}
      <button
        type="button"
        className="vadd"
        onClick={() => {
          const id = next.current++;
          added.current = id;
          setRows((x) => [...x, { id, node: blank }]);
        }}
      >
        + {add}
      </button>
    </div>
  );
}
