import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addAnalysisPlan, archiveAnalysisPlan } from "@/app/actions/plan";
import { analysesDue } from "@/lib/tasks";
import { EVERY_LABEL } from "@/lib/onboarding";
import { Back, Flash, type Msg } from "@/components/ui";

const KINDS = [
  { key: "produit", title: "Produits", ph: "ex. Fromages frais" },
  { key: "surface", title: "Surfaces", ph: "ex. Plans de travail (Listeria)" },
] as const;

/** Plan de contrôle et d'analyse : analyses de produits et de surfaces, chacune avec sa fréquence */
export default async function PlanAnalyses({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const due = await analysesDue(s.uid);
  const ret = "/plan/analyses";
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Plan de contrôle et d&apos;analyse</h1>
      <Flash {...m} />

      {KINDS.map((k) => {
        const rows = due.filter((d) => (d.target_kind === "surface" ? "surface" : "produit") === k.key);
        return (
          <section key={k.key} className="card">
            <h2>{k.title}</h2>
            {rows.length === 0 ? <p className="meta">Aucune analyse prévue.</p> : (
              <ul className="list">
                {rows.map((d) => (
                  <li key={d.id}>
                    <span>
                      <b>{d.label}</b>
                      <div className="meta">{EVERY_LABEL[Number(d.every_months)] ?? "Chaque mois"}{d.description ? ` · ${d.description}` : ""}</div>
                    </span>
                    <form action={archiveAnalysisPlan}>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="back" value={ret} />
                      <button className="linkbtn" type="submit">Retirer</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <details className="sub-details">
              <summary>Ajouter</summary>
              <form action={addAnalysisPlan}>
                <input type="hidden" name="back" value={ret} />
                <input type="hidden" name="target_kind" value={k.key} />
                <label htmlFor={`l-${k.key}`}>Intitulé</label>
                <input id={`l-${k.key}`} name="label" placeholder={k.ph} required />
                <label htmlFor={`e-${k.key}`}>Fréquence</label>
                <select id={`e-${k.key}`} name="every_months" defaultValue="1">
                  {Object.entries(EVERY_LABEL).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
                <label htmlFor={`d-${k.key}`}>Description</label>
                <input id={`d-${k.key}`} name="description" placeholder="facultatif" />
                <button className="btn" type="submit">Ajouter au plan</button>
              </form>
            </details>
          </section>
        );
      })}
      <p className="hint"><Link href="/analyses">Noter un prélèvement ou un résultat →</Link></p>
    </>
  );
}
