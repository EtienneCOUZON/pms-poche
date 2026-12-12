import { saveRecipe } from "@/app/actions/saisies";
import { num } from "@/lib/dates";
import RecipeFields, { type RecipeRow } from "@/components/RecipeForm";
import DynList from "@/components/DynList";

export type Check = { name: string; unit: string; min_val: number | null; max_val: number | null };

/** Un point à surveiller : champs aux noms répétés (lus dans l'ordre), sans identifiant pour pouvoir être dupliqué */
function CheckRow({ c }: { c?: Check }) {
  const v = (x: number | null | undefined) => (x === null || x === undefined ? "" : num(x));
  return (
    <>
      <input className="vname" name="chk_name" defaultValue={c?.name} placeholder="ex. Température de pasteurisation" aria-label="Ce qu'on mesure" />
      <div className="row3">
        <label>Unité<input name="chk_unit" defaultValue={c?.unit} placeholder="°C, pH" /></label>
        <label>Mini<input name="chk_min" inputMode="decimal" defaultValue={v(c?.min_val)} placeholder="ex. 72" /></label>
        <label>Maxi<input name="chk_max" inputMode="decimal" defaultValue={v(c?.max_val)} placeholder="sans" /></label>
      </div>
    </>
  );
}

/** Fiche produit puis points à surveiller en fabrication, enregistrés ensemble */
export default function ProductForm({ r, checks = [], first, submit }: { r?: RecipeRow; checks?: Check[]; first?: boolean; submit: string }) {
  return (
    <form action={saveRecipe}>
      {first && <input type="hidden" name="first" value="1" />}
      <section className="card">
        <h2>Fiche produit</h2>
        <RecipeFields r={r} />
      </section>

      <section className="card">
        <h2>Points à surveiller en fabrication</h2>
        <p className="meta" style={{ marginTop: -4, marginBottom: 12 }}>Demandés à chaque fabrication. Hors limites : une non-conformité s&apos;ouvre.</p>
        <DynList add="Ajouter un point" items={checks.map((c, i) => <CheckRow key={i} c={c} />)} blank={<CheckRow />} />
      </section>

      <button className="btn" type="submit">{submit}</button>
    </form>
  );
}
