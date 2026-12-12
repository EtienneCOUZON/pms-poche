import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addAnalysisPlan, addAnalysisPoint, archiveAnalysisPlan, archiveAnalysisPoint } from "@/app/actions/plan";
import { all } from "@/lib/db";
import { analysesDue } from "@/lib/tasks";
import { EVERY_LABEL } from "@/lib/onboarding";
import { Back, Flash, type Msg } from "@/components/ui";

const KINDS = [
  { key: "produit", title: "Produits" },
  { key: "surface", title: "Surfaces" },
] as const;

/** Plan de contrôle et d'analyse : analyses de produits et de surfaces, chacune avec sa fréquence et ses prélèvements */
export default async function PlanAnalyses({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const due = await analysesDue(s.uid);
  const points = await all<{ id: number; plan_id: number; label: string; description: string }>(
    "SELECT id, plan_id, label, description FROM analysis_points WHERE user_id = ? AND archived = 0 ORDER BY id",
    [s.uid],
  );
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
              <div>
                {rows.map((d) => {
                  const pts = points.filter((p) => p.plan_id === d.id);
                  return (
                    <div key={d.id} className="an-item" id={`a-${d.id}`}>
                      <b>{d.label}</b>
                      <div className="meta">{EVERY_LABEL[Number(d.every_months)] ?? "Chaque mois"}{d.description ? ` · ${d.description}` : ""}</div>
                      <div className="an-pts">
                        <span className="an-h">Prélèvements</span>
                        {pts.length === 0 && <p className="meta" style={{ margin: "2px 0 6px" }}>Aucun : un seul prélèvement, au nom de l&apos;analyse.</p>}
                        {pts.map((p) => (
                          <div key={p.id} className="an-pt">
                            <span>{p.label}{p.description && <small> · {p.description}</small>}</span>
                            <form action={archiveAnalysisPoint}>
                              <input type="hidden" name="id" value={p.id} />
                              <input type="hidden" name="back" value={ret} />
                              <button className="vx" type="submit" aria-label={`Retirer ${p.label}`}>
                                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                              </button>
                            </form>
                          </div>
                        ))}
                        <form action={addAnalysisPoint} className="an-add">
                          <input type="hidden" name="plan_id" value={d.id} />
                          <input type="hidden" name="back" value={ret} />
                          <input name="label" placeholder={d.target_kind === "surface" ? "ex. Siphon de la fromagerie" : "ex. Tomme, lot du jour"} aria-label="Nouveau prélèvement" required />
                          <button className="btn small ghost" type="submit">+ Ajouter</button>
                        </form>
                      </div>
                      <form action={archiveAnalysisPlan}>
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="back" value={ret} />
                        <button className="linkbtn" type="submit">Retirer cette analyse</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      <section className="card">
        <h2>Ajouter une analyse</h2>
        <form action={addAnalysisPlan}>
          <input type="hidden" name="back" value={ret} />
          <label htmlFor="a-kind">Catégorie</label>
          <select id="a-kind" name="target_kind" defaultValue="produit">
            <option value="produit">Produit</option>
            <option value="surface">Surface</option>
          </select>
          <label htmlFor="a-label">Intitulé</label>
          <input id="a-label" name="label" placeholder="ex. Fromages frais, ou Plans de travail" required />
          <label htmlFor="a-every">Fréquence</label>
          <select id="a-every" name="every_months" defaultValue="1">
            {Object.entries(EVERY_LABEL).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
          <label htmlFor="a-desc">Description</label>
          <input id="a-desc" name="description" placeholder="facultatif" />
          <button className="btn" type="submit">Ajouter au plan</button>
        </form>
      </section>
      <p className="hint"><Link href="/analyses">Noter un prélèvement ou un résultat →</Link></p>
    </>
  );
}
