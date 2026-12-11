"use client";

import { useEffect, useRef, useState } from "react";
import { QUICK_ACTIONS } from "@/lib/ref";

const toNum = (v: string) => {
  const n = Number(v.replace(",", ".").trim());
  return v.trim() !== "" && Number.isFinite(n) ? n : null;
};

/** Température (+ « Fait par » à côté) et action corrective, demandée seulement si la valeur sort des limites de l'enceinte */
export default function TempField({
  id,
  min,
  max,
  children,
}: {
  id: string;
  min: number;
  max: number;
  children?: React.ReactNode;
}) {
  const [v, setV] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  // Formulaire vidé (relevé noté hors ligne) : on vide aussi la valeur
  useEffect(() => {
    const form = ref.current?.form;
    const clear = () => setV("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  const n = toNum(v);
  const out = n !== null && (n < min || n > max);
  return (
    <>
      <div className="row">
        <div>
          <label htmlFor={`${id}-v`}>Température (°C)</label>
          <input
            ref={ref}
            id={`${id}-v`}
            name="value"
            inputMode="decimal"
            placeholder={`entre ${String(min).replace(".", ",")} et ${String(max).replace(".", ",")}`}
            autoComplete="off"
            required
            value={v}
            onChange={(e) => setV(e.target.value)}
            className={out ? "out" : undefined}
          />
        </div>
        {/* « Fait par » */}
        <div>{children}</div>
      </div>
      {out && (
        <div className="outbox" role="alert">
          <b>Hors limites.</b> Qu&apos;avez-vous fait ?
          <div className="chips" style={{ marginTop: 8 }}>
            {QUICK_ACTIONS.map((q) => (
              <label key={q}>
                <input type="checkbox" name="acts" value={q} /> {q}
              </label>
            ))}
          </div>
          <input
            name="action"
            placeholder="Précision : devenir des produits, heure du contrôle…"
            aria-label="Précision sur l'action corrective"
            style={{ marginTop: 8 }}
          />
          <span className="hint">
            Une non-conformité s&apos;ouvrira automatiquement.
          </span>
        </div>
      )}
    </>
  );
}
