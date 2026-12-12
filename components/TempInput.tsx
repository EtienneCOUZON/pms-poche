"use client";

import { useEffect, useRef, useState } from "react";

/** Inverse le signe d'une saisie ("3,5" ↔ "-3,5"), y compris le « − » typographique */
const flip = (v: string) => {
  const t = v.trim();
  if (t.startsWith("-") || t.startsWith("−")) return t.slice(1);
  return "-" + t;
};

/**
 * Champ de température qui accepte les valeurs négatives.
 * Le pavé décimal du téléphone (iPhone surtout) n'a pas de touche « − » : le bouton ± inverse le signe.
 */
export default function TempInput({
  defaultValue = "",
  onValue,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "value" | "onChange"> & {
  defaultValue?: string;
  onValue?: (v: string) => void;
}) {
  const [v, setV] = useState(defaultValue);
  const ref = useRef<HTMLInputElement>(null);
  const set = (x: string) => {
    setV(x);
    onValue?.(x);
  };
  // Formulaire vidé (relevé noté hors ligne) : on vide aussi la valeur
  useEffect(() => {
    const form = ref.current?.form;
    const clear = () => set("");
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <span className="signed">
      <input ref={ref} inputMode="decimal" autoComplete="off" {...props} value={v} onChange={(e) => set(e.target.value)} />
      <button
        type="button"
        className="signbtn"
        aria-label="Changer le signe (valeur négative)"
        title="Valeur négative"
        onClick={() => {
          set(flip(v));
          ref.current?.focus();
        }}
      >
        ±
      </button>
    </span>
  );
}
