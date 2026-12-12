import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { num } from "@/lib/dates";
import { INSTRUMENT_KINDS } from "@/lib/ref";
import { addAnalysisPlan, addInstrument, archiveAnalysisPlan, archiveInstrument } from "@/app/actions/plan";
import { analysesDue, instrumentsToday } from "@/lib/tasks";
import { Back, Flash, type Msg } from "@/components/ui";

/** Plan de contrôle et d'analyse : analyses prévues et instruments de mesure à vérifier */
export default async function PlanAnalyses({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const [due, ins] = await Promise.all([analysesDue(s.uid), instrumentsToday(s.uid)]);
  const ret = "/plan/analyses";
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Plan de contrôle et d&apos;analyse</h1>
      <p className="sub">Analyses à prévoir et instruments à vérifier.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Analyses</h2>
        {due.length === 0 ? <p className="meta">Aucune analyse prévue.</p> : (
          <ul className="list">
            {due.map((d) => (
              <li key={d.id}>
                <span><b>{d.label}</b><div className="meta">{Number(d.every_months) > 1 ? `${d.per_month} tous les ${d.every_months} mois` : `${d.per_month} par mois`}{d.description ? ` · ${d.description}` : ""}</div></span>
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
          <summary>Ajouter une analyse</summary>
          <form action={addAnalysisPlan}>
            <input type="hidden" name="back" value={ret} />
            <label htmlFor="pl">Intitulé</label>
            <input id="pl" name="label" placeholder="ex. Analyse des palets" required />
            <div className="row">
              <div><label htmlFor="pk">Cible</label><select id="pk" name="target_kind" defaultValue="produit"><option value="produit">Produit fini</option><option value="surface">Surface</option></select></div>
              <div><label htmlFor="pm">Nombre</label><input id="pm" name="per_month" inputMode="numeric" defaultValue="1" /></div>
            </div>
            <label htmlFor="pe">Fréquence</label>
            <select id="pe" name="every_months" defaultValue="1">
              <option value="1">Chaque mois</option><option value="2">Tous les 2 mois</option><option value="3">Chaque trimestre</option><option value="6">Chaque semestre</option><option value="12">Chaque année</option>
            </select>
            <label htmlFor="pg">Germes</label>
            <input id="pg" name="germs" placeholder="ex. Listeria, E. coli" />
            <label htmlFor="pd">Description</label>
            <input id="pd" name="description" placeholder="facultatif" />
            <button className="btn" type="submit">Ajouter au plan</button>
          </form>
        </details>
      </section>

      <section className="card">
        <h2>Instruments de mesure</h2>
        {ins.length === 0 ? <p className="meta">Aucun instrument.</p> : (
          <ul className="list">
            {ins.map((i) => (
              <li key={i.id}>
                <span><b>{i.name}</b><div className="meta">± {num(i.tolerance)}{i.kind === "phmetre" ? "" : " °C"} · {i.frequency === "utilisation" ? "avant chaque utilisation" : "chaque mois"}{i.description ? ` · ${i.description}` : ""}</div></span>
                <form action={archiveInstrument}>
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="back" value={ret} />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <details className="sub-details">
          <summary>Ajouter un instrument</summary>
          <form action={addInstrument}>
            <input type="hidden" name="back" value={ret} />
            <label htmlFor="iname">Nom</label>
            <input id="iname" name="name" placeholder="ex. Thermomètre sonde" required />
            <div className="row">
              <div>
                <label htmlFor="ikind">Type</label>
                <select id="ikind" name="kind" defaultValue="thermometre">
                  {Object.entries(INSTRUMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="itol">Tolérance ±</label>
                <input id="itol" name="tolerance" inputMode="decimal" defaultValue="1" required />
              </div>
            </div>
            <label htmlFor="idesc">Description</label>
            <input id="idesc" name="description" placeholder="facultatif" />
            <button className="btn" type="submit">Ajouter au plan</button>
          </form>
        </details>
      </section>
      <p className="hint"><Link href="/analyses">Noter un prélèvement ou un résultat →</Link></p>
    </>
  );
}
