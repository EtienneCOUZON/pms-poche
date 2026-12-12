import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { FREQUENCES } from "@/lib/ref";
import { addCleaningPlan, archiveCleaningPlan } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";

type L = { id: number; zone: string; frequency: string; product: string; method: string; assignee: string };
const ORDER = ["fabrication", "utilisation", "jour", "semaine", "mois"];

/** Plan de nettoyage : chaque tâche apparaît dans « Mes relevés » le jour où elle est due */
export default async function PlanNettoyage({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<L>("SELECT id, zone, frequency, product, method, assignee FROM cleaning_plan WHERE user_id = ? AND archived = 0 ORDER BY id", [s.uid]);
  const team = await all<{ name: string }>("SELECT name FROM team_members WHERE user_id = ? AND archived = 0 ORDER BY name", [s.uid]);
  const groups = ORDER.map((f) => ({ f, items: rows.filter((r) => r.frequency === f) })).filter((g) => g.items.length > 0);
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Plan de nettoyage et désinfection</h1>
      <p className="sub">Chaque tâche apparaît dans vos relevés le jour où elle est due.</p>
      <Flash {...m} />
      {groups.map((g) => (
        <section key={g.f} className="card">
          <h2>{FREQUENCES[g.f]}</h2>
          <ul className="list">
            {g.items.map((r) => (
              <li key={r.id}>
                <span>
                  <b>{r.zone}</b>
                  <div className="meta">{[r.product, r.method].filter(Boolean).join(", ") || "Produit non précisé"}{r.assignee ? ` · ${r.assignee}` : ""}</div>
                </span>
                <form action={archiveCleaningPlan}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="back" value="/plan/nettoyage" />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="card">
        <h2>Ajouter une tâche</h2>
        <form action={addCleaningPlan}>
          <input type="hidden" name="back" value="/plan/nettoyage" />
          <label htmlFor="zone">Zone ou matériel</label>
          <input id="zone" name="zone" placeholder="ex. Clayettes de la cave" required />
          <div className="row">
            <div>
              <label htmlFor="frequency">Fréquence</label>
              <select id="frequency" name="frequency" defaultValue="jour">
                {Object.entries(FREQUENCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="assignee">Responsable</label>
              {team.length > 0 ? (
                <select id="assignee" name="assignee" defaultValue="">
                  <option value="">Tout le monde</option>
                  {team.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                </select>
              ) : (
                <input id="assignee" name="assignee" placeholder="facultatif" />
              )}
            </div>
          </div>
          <label htmlFor="product">Produit</label>
          <input id="product" name="product" placeholder="ex. détergent chloré" />
          <label htmlFor="method">Méthode</label>
          <input id="method" name="method" placeholder="ex. brosse, raclette, rinçage" />
          <button className="btn" type="submit">Ajouter au plan</button>
        </form>
      </section>
    </>
  );
}
