import { requireUser } from "@/lib/auth";
import { fr, today } from "@/lib/dates";
import { CONTROL_FREQ, controlsToday, type PlanKind } from "@/lib/controles";
import { addControl, archiveControl } from "@/app/actions/plan";
import { Back, Flash } from "@/components/ui";

const TEXT: Record<PlanKind, { title: string; sub: string; label: string; ph: string; date: string; notes: string; notesPh: string; freq: string }> = {
  maintenance: {
    title: "Plan de maintenance",
    sub: "Conservez la preuve de chaque passage (rapport, facture).",
    label: "Intitulé",
    ph: "ex. Révision de la chambre froide",
    date: "Date de passage",
    notes: "Prestataire",
    notesPh: "facultatif",
    freq: "an",
  },
  nuisibles: {
    title: "Plan de gestion des nuisibles",
    sub: "Pièges, appâts, passages du prestataire.",
    label: "Intitulé",
    ph: "ex. Contrôle des pièges",
    date: "Prochain passage",
    notes: "Prestataire ou emplacement",
    notesPh: "facultatif",
    freq: "mois",
  },
  autre: {
    title: "Autres relevés",
    sub: "Tout autre contrôle à faire régulièrement.",
    label: "Intitulé",
    ph: "ex. Contrôle des étiquettes",
    date: "Date (facultatif)",
    notes: "Précision",
    notesPh: "facultatif",
    freq: "semaine",
  },
};

/** Page de modification d'un plan de contrôles (maintenance, nuisibles, autres) */
export default async function ControlPlan({ kind, path, m }: { kind: PlanKind; path: string; m: { ok?: string; erreur?: string } }) {
  const s = await requireUser();
  const rows = await controlsToday(s.uid, kind);
  const t = TEXT[kind];
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>{t.title}</h1>
      <p className="sub">{t.sub}</p>
      <Flash {...m} />

      <section className="card">
        {rows.length === 0 ? (
          <p className="meta" style={{ margin: 0 }}>Rien de prévu pour l&apos;instant.</p>
        ) : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id}>
                <span>
                  <b>{r.label}</b>
                  <div className="meta">
                    {CONTROL_FREQ[r.frequency]}
                    {r.next_on ? ` · prochain le ${fr(r.next_on)}` : ""}
                    {r.notes ? ` · ${r.notes}` : ""}
                  </div>
                </span>
                <form action={archiveControl}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="back" value={path} />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Ajouter</h2>
        <form action={addControl}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="back" value={path} />
          <label htmlFor="label">{t.label}</label>
          <input id="label" name="label" placeholder={t.ph} required />
          <div className="row">
            <div>
              <label htmlFor="frequency">Fréquence</label>
              <select id="frequency" name="frequency" defaultValue={t.freq}>
                {Object.entries(CONTROL_FREQ).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="next_on">{t.date}</label>
              <input id="next_on" name="next_on" type="date" min={today()} />
            </div>
          </div>
          <label htmlFor="notes">{t.notes}</label>
          <input id="notes" name="notes" placeholder={t.notesPh} />
          <button className="btn" type="submit">Ajouter au plan</button>
        </form>
      </section>
    </>
  );
}
