import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { archiveRecipe } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";
import ProductForm, { type Check, type RecipeAnalysis } from "@/components/ProductForm";
import { typeOf } from "@/lib/recipe-types";
import { pendingPoints } from "@/lib/points";
import Link from "next/link";
import type { RecipeRow } from "@/components/RecipeForm";

/** Fiche produit : accès aux enregistrements des points critiques, puis la fiche, son diagramme, ses points critiques et ses analyses */
export default async function Recette({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const r = await one<RecipeRow & { id: number; name: string }>("SELECT * FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(id), s.uid]);
  if (!r) notFound();
  const [checks, analyses, steps, pending] = await Promise.all([
    all<Check>("SELECT id, name, unit, min_val, max_val, action FROM recipe_checks WHERE recipe_id = ? AND user_id = ? ORDER BY id", [r.id, s.uid]),
    all<RecipeAnalysis>("SELECT id, target_kind, label, every_months, germs FROM analysis_plan WHERE recipe_id = ? AND user_id = ? AND archived = 0 ORDER BY id", [r.id, s.uid]),
    all<{ label: string; detail: string; critical: number }>(
      "SELECT st.label, st.detail, st.critical FROM diagram_steps st JOIN recipe_diagrams d ON d.id = st.diagram_id WHERE d.recipe_id = ? AND d.user_id = ? ORDER BY st.position",
      [r.id, s.uid],
    ),
    pendingPoints(s.uid, r.id),
  ]);

  return (
    <>
      <Back href="/recettes" label="Fiches produits" />
      <h1>{r.name}</h1>
      <Flash {...m} />
      {checks.length > 0 && (
        <Link href={`/recettes/${r.id}/points`} className="rl none card" style={{ display: "flex", marginBottom: 14, padding: "14px 16px" }}>
          <span className="tx">
            <b>Enregistrements des points critiques</b>
            <span className="meta">{pending.length ? `${pending.length} lot${pending.length > 1 ? "s" : ""} à contrôler` : "Tous les lots récents sont contrôlés"}</span>
          </span>
          <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      )}
      <ProductForm
        r={r}
        checks={checks}
        analyses={analyses}
        diagram={steps.length ? steps.map((x) => ({ label: x.label, detail: x.detail, critical: !!x.critical })) : null}
        template={typeOf(r.category)?.steps ?? []}
        submit="Enregistrer"
      />
      <form action={archiveRecipe} style={{ marginTop: 14 }}>
        <input type="hidden" name="id" value={r.id} />
        <button className="linkbtn" type="submit">Archiver ce produit (il ne sera plus proposé)</button>
      </form>
    </>
  );
}
