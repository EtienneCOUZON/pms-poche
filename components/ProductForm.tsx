import { saveRecipe } from "@/app/actions/saisies";
import { num } from "@/lib/dates";
import { EVERY_LABEL } from "@/lib/onboarding";
import RecipeFields, { type RecipeRow } from "@/components/RecipeForm";
import DynList from "@/components/DynList";
import DiagramEditor, { type Step } from "@/components/DiagramEditor";
import TempInput from "@/components/TempInput";

export type Check = { id?: number; name: string; unit: string; min_val: number | null; max_val: number | null; action?: string };
export type RecipeAnalysis = { id?: number; target_kind: string; label: string; every_months: number; germs: string };

const v = (x: number | null | undefined) => (x === null || x === undefined ? "" : num(x));

/** Un point critique : champs aux noms répétés (lus dans l'ordre) ; chk_id garde le lien avec les enregistrements déjà faits */
function CheckRow({ c }: { c?: Check }) {
  return (
    <>
      <input type="hidden" name="chk_id" value={c?.id ?? ""} />
      <input className="vname" name="chk_name" defaultValue={c?.name} placeholder="ex. Température de pasteurisation" aria-label="Ce qu'on contrôle" />
      <div className="row3">
        <label>Unité<input name="chk_unit" defaultValue={c?.unit} placeholder="°C, pH" /></label>
        <label>Mini<TempInput name="chk_min" defaultValue={v(c?.min_val)} placeholder="ex. 72" /></label>
        <label>Maxi<TempInput name="chk_max" defaultValue={v(c?.max_val)} placeholder="sans" /></label>
      </div>
      <label>Si hors limites<input name="chk_action" defaultValue={c?.action} placeholder="ex. recommencer la pasteurisation, lot déclassé" /></label>
    </>
  );
}

/** Une analyse rattachée au produit : analyse produit ou vérification de la DLC, avec sa fréquence */
function AnalysisRow({ a }: { a?: RecipeAnalysis }) {
  return (
    <>
      <input type="hidden" name="an_id" value={a?.id ?? ""} />
      <label style={{ margin: "0 40px 0 0" }}>Type d&apos;analyse
        <select name="an_kind" defaultValue={a?.target_kind === "dlc" ? "dlc" : "produit"}>
          <option value="produit">Analyse produit</option>
          <option value="dlc">Vérification de la DLC</option>
        </select>
      </label>
      <label>Intitulé<input name="an_label" defaultValue={a?.label} placeholder="ex. Analyse produit fini" /></label>
      <div className="row">
        <label>Fréquence
          <select name="an_every" defaultValue={String(a?.every_months ?? 3)}>
            {Object.entries(EVERY_LABEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
        <label>Germes recherchés<input name="an_germs" defaultValue={a?.germs} placeholder="ex. Listeria" /></label>
      </div>
    </>
  );
}

/** Fiche produit, diagramme, points critiques à contrôler, analyses : enregistrés ensemble */
export default function ProductForm({ r, checks = [], analyses = [], diagram = null, template = [], first, prefill, submit }: {
  r?: RecipeRow; checks?: Check[]; analyses?: RecipeAnalysis[]; diagram?: Step[] | null; template?: string[]; first?: boolean; prefill?: boolean; submit: string;
}) {
  return (
    <form action={saveRecipe}>
      {first && <input type="hidden" name="first" value="1" />}
      <section className="card">
        <h2>Fiche produit</h2>
        <RecipeFields r={r} prefill={prefill} first={first} />
      </section>

      <section className="card">
        <h2>Diagramme de fabrication</h2>
        <p className="meta" style={{ marginTop: -4, marginBottom: 12 }}>Facultatif : les étapes de fabrication, dans l&apos;ordre.</p>
        <DiagramEditor initial={diagram} template={template} />
      </section>

      <section className="card">
        <h2>Points critiques à contrôler</h2>
        <p className="meta" style={{ marginTop: -4, marginBottom: 12 }}>Contrôlés et enregistrés pour chaque lot. Hors limites : une non-conformité s&apos;ouvre.</p>
        <DynList add="Ajouter un point critique" items={checks.map((c, i) => <CheckRow key={i} c={c} />)} blank={<CheckRow />} />
      </section>

      <section className="card">
        <h2>Analyses</h2>
        <p className="meta" style={{ marginTop: -4, marginBottom: 12 }}>Ajoutées au plan de contrôle et d&apos;analyse. À chaque prélèvement, vous indiquez le lot.</p>
        <DynList add="Ajouter une analyse" items={analyses.map((a, i) => <AnalysisRow key={i} a={a} />)} blank={<AnalysisRow />} />
      </section>

      <button className="btn" type="submit">{submit}</button>
    </form>
  );
}
