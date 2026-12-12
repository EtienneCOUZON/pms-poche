import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { archiveRecipe } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";
import ProductForm, { type Check } from "@/components/ProductForm";
import type { RecipeRow } from "@/components/RecipeForm";

/** Modifier une fiche produit : la fiche et ses points à surveiller, sur la même page */
export default async function Recette({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const r = await one<RecipeRow & { id: number; name: string }>("SELECT * FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(id), s.uid]);
  if (!r) notFound();
  const checks = await all<Check>("SELECT name, unit, min_val, max_val FROM recipe_checks WHERE recipe_id = ? AND user_id = ? ORDER BY id", [r.id, s.uid]);

  return (
    <>
      <Back href="/recettes" label="Fiches produits" />
      <h1>{r.name}</h1>
      <Flash {...m} />
      <ProductForm r={r} checks={checks} submit="Enregistrer" />
      <form action={archiveRecipe} style={{ marginTop: 14 }}>
        <input type="hidden" name="id" value={r.id} />
        <button className="linkbtn" type="submit">Archiver ce produit (il ne sera plus proposé)</button>
      </form>
    </>
  );
}
