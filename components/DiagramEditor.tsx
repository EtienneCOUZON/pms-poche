"use client";

import { useState } from "react";

export type Step = { label: string; detail: string; critical: boolean };

/**
 * Diagramme de fabrication interactif : des étapes dans l'ordre, reliées par des flèches.
 * Touchez une étape pour la modifier ; ajoutez, déplacez, retirez ; marquez les points critiques.
 * Pas de diagramme par défaut : « + Ajouter un diagramme » le crée à partir des étapes du type de recette.
 * Envoyé avec la fiche dans le champ caché « diagram » (JSON), vide s'il n'y a pas de diagramme.
 */
export default function DiagramEditor({ initial, template }: { initial: Step[] | null; template: string[] }) {
  const [steps, setSteps] = useState<Step[] | null>(initial);
  const [open, setOpen] = useState<number | null>(null);

  if (!steps) {
    return (
      <>
        <input type="hidden" name="diagram" value="" />
        <button
          type="button"
          className="vadd"
          onClick={() => setSteps((template.length ? template : ["Réception", "Fabrication", "Conditionnement", "Stockage et vente"]).map((label) => ({ label, detail: "", critical: false })))}
        >
          + Ajouter un diagramme
        </button>
      </>
    );
  }

  const set = (i: number, patch: Partial<Step>) => setSteps((x) => x!.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) =>
    setSteps((x) => {
      const a = [...x!];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      setOpen(j);
      return a;
    });
  const insert = (i: number) => {
    setSteps((x) => [...x!.slice(0, i), { label: "Nouvelle étape", detail: "", critical: false }, ...x!.slice(i)]);
    setOpen(i);
  };
  const remove = (i: number) => {
    setSteps((x) => x!.filter((_, k) => k !== i));
    setOpen(null);
  };
  const clean = steps.filter((s) => s.label.trim());

  return (
    <div className="dg">
      <input type="hidden" name="diagram" value={JSON.stringify(clean)} />
      <ol className="dg-flow">
        {steps.map((s, i) => (
          <li key={i}>
            <div className={`dg-step${s.critical ? " ccp" : ""}${open === i ? " on" : ""}`}>
              <button type="button" className="dg-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span className="dg-n">{i + 1}</span>
                <span className="dg-t">
                  <b>{s.label || "Étape sans nom"}</b>
                  {s.detail && <small>{s.detail}</small>}
                </span>
                {s.critical && <span className="dg-ccp">Point critique</span>}
              </button>
              {open === i && (
                <div className="dg-edit">
                  <label>Étape<input value={s.label} onChange={(e) => set(i, { label: e.target.value })} /></label>
                  <label>Paramètres<input value={s.detail} placeholder="ex. 72 °C pendant 15 s" onChange={(e) => set(i, { detail: e.target.value })} /></label>
                  <label className="check">
                    <input type="checkbox" checked={s.critical} onChange={(e) => set(i, { critical: e.target.checked })} />
                    <span>Point critique (contrôlé à chaque lot)</span>
                  </label>
                  <div className="dg-tools">
                    <button type="button" className="btn small ghost" onClick={() => move(i, -1)} disabled={i === 0}>↑ Monter</button>
                    <button type="button" className="btn small ghost" onClick={() => move(i, 1)} disabled={i === steps.length - 1}>↓ Descendre</button>
                    <button type="button" className="btn small ghost" onClick={() => insert(i + 1)}>+ Étape après</button>
                    <button type="button" className="linkbtn" onClick={() => remove(i)}>Retirer</button>
                  </div>
                </div>
              )}
            </div>
            {i < steps.length - 1 && <span className="dg-arrow" aria-hidden="true">↓</span>}
          </li>
        ))}
      </ol>
      <button type="button" className="vadd" onClick={() => insert(steps.length)}>+ Ajouter une étape</button>
      <button type="button" className="linkbtn" style={{ marginTop: 8 }} onClick={() => { setSteps(null); setOpen(null); }}>Supprimer le diagramme</button>
    </div>
  );
}
