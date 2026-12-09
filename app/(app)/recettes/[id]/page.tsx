import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { num } from "@/lib/dates";
import { addRecipeCheck, archiveRecipe, removeRecipeCheck, updateRecipe } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";
import RecipeFields, { type RecipeRow } from "@/components/RecipeForm";

type C = { id: number; name: string; unit: string; min_val: number | null; max_val: number | null };

const EXAMPLES = [
  "Pasteurisation : température (°C), durée (min)",
  "Acidification : pH, ou acidité (°D)",
  "Cuisson : température à cœur (°C)",
  "Refroidissement : température après 2 h (°C)",
  "Stérilisation des bocaux : température (°C), durée (min)",
];

export default async function Recette({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const r = await one<RecipeRow & { id: number; name: string }>("SELECT * FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(id), s.uid]);
  if (!r) notFound();
  const checks = await all<C>("SELECT id, name, unit, min_val, max_val FROM recipe_checks WHERE recipe_id = ? AND user_id = ? ORDER BY id", [r.id, s.uid]);
  const lim = (c: C) =>
    c.min_val !== null && c.max_val !== null
      ? `${num(c.min_val)} à ${num(c.max_val)} ${c.unit}`
      : c.min_val !== null
        ? `au moins ${num(c.min_val)} ${c.unit}`
        : c.max_val !== null
          ? `au plus ${num(c.max_val)} ${c.unit}`
          : `noté sans limite (${c.unit || "valeur"})`;

  return (
    <>
      <Back href="/recettes" label="Recettes" />
      <h1>{r.name}</h1>
      <Flash {...m} />

      <section className="card">
        <h2>Points à surveiller en fabrication</h2>
        <p className="meta" style={{ marginTop: -4 }}>
          Les étapes clés de votre PMS. Leur valeur est demandée à chaque fabrication ; hors limites, une non-conformité s&apos;ouvre.
        </p>
        {checks.length > 0 && (
          <ul className="list" style={{ margin: "8px 0" }}>
            {checks.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.name}</b>
                  <div className="meta">{lim(c)}</div>
                </span>
                <form action={removeRecipeCheck}>
                  <input type="hidden" name="recipe_id" value={r.id} />
                  <input type="hidden" name="check_id" value={c.id} />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <details open={checks.length === 0}>
          <summary>Ajouter un point</summary>
          <form action={addRecipeCheck}>
            <input type="hidden" name="recipe_id" value={r.id} />
            <label htmlFor="c-name">Ce qu&apos;on mesure</label>
            <input id="c-name" name="name" placeholder="ex. Température de pasteurisation" required />
            <div className="row3">
              <div>
                <label htmlFor="c-unit">Unité</label>
                <input id="c-unit" name="unit" placeholder="°C, pH, min" />
              </div>
              <div>
                <label htmlFor="c-min">Mini</label>
                <input id="c-min" name="min_val" inputMode="decimal" placeholder="ex. 72" />
              </div>
              <div>
                <label htmlFor="c-max">Maxi</label>
                <input id="c-max" name="max_val" inputMode="decimal" placeholder="vide = sans" />
              </div>
            </div>
            <p className="hint">Exemples : {EXAMPLES.join(" · ")}. Reprenez les valeurs de votre PMS ou de votre guide de bonnes pratiques.</p>
            <button className="btn ghost" type="submit">Ajouter le point</button>
          </form>
        </details>
      </section>

      <section className="card">
        <h2>Fiche produit</h2>
        <form action={updateRecipe}>
          <RecipeFields r={r} />
          <button className="btn" type="submit">Enregistrer les modifications</button>
        </form>
      </section>

      <form action={archiveRecipe}>
        <input type="hidden" name="id" value={r.id} />
        <button className="linkbtn" type="submit">Archiver cette recette (elle ne sera plus proposée)</button>
      </form>
    </>
  );
}
