"use client";

import { useRouter } from "next/navigation";
import { RECIPE_TYPES } from "@/lib/recipe-types";

/**
 * Type de recette. À la création (prefill), choisir un type recharge la fiche préremplie pour ce type
 * (durée de vie, points critiques, analyses, étapes du diagramme), en gardant ce qui est déjà saisi en haut de la fiche.
 */
export default function TypeSelect({ value, prefill, first }: { value: string; prefill?: boolean; first?: boolean }) {
  const router = useRouter();
  const groups = [...new Set(RECIPE_TYPES.map((x) => x.group))];
  return (
    <select
      id="category"
      name="category"
      defaultValue={value}
      onChange={(e) => {
        if (!prefill) return;
        const q = new URLSearchParams();
        if (e.target.value) q.set("type", e.target.value);
        const keep: [string, string][] = [["name", "nom"], ["code", "code"], ["net_weight", "poids"], ["ingredients", "ing"]];
        for (const [id, k] of keep) {
          const v = (document.getElementById(id) as HTMLInputElement | null)?.value.trim();
          if (v) q.set(k, v);
        }
        if (first) q.set("premiere", "1");
        router.replace(`/recettes/nouvelle?${q}`, { scroll: false });
      }}
    >
      <option value="">{prefill ? "Choisir le type de produit" : "Non précisé"}</option>
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {RECIPE_TYPES.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
