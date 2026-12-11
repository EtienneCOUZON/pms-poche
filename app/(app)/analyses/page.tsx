import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, today } from "@/lib/dates";
import { addAnalysis } from "@/app/actions/saisies";
import { addAnalysisPlan, addSample, addSampleResult, archiveAnalysisPlan } from "@/app/actions/plan";
import { analysesDue } from "@/lib/tasks";
import { Author, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";

type A = {
  id: number; lab: string; sampled_on: string; target: string; batch_code: string; germ: string; result: string; conform: number;
  report_ref: string; cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string;
};
type Sample = { id: number; target: string; germs: string; lab: string; sent_on: string };

export default async function Analyses({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<A>("SELECT * FROM analyses WHERE user_id = ? ORDER BY sampled_on DESC, id DESC LIMIT 100", [s.uid]);
  const [pending, due, batches] = await Promise.all([
    all<Sample>("SELECT id, target, germs, lab, sent_on FROM samples WHERE user_id = ? AND status = 'attente' AND cancelled_at IS NULL ORDER BY sent_on, id", [s.uid]),
    analysesDue(s.uid),
    all<{ id: number; code: string; name: string }>(
      `SELECT b.id, b.code, r.name FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.id DESC LIMIT 30`,
      [s.uid],
    ),
  ]);

  return (
    <>
      <h1>Analyse</h1>
      <p className="sub">Deux temps : le prélèvement, puis le résultat du laboratoire. Gardez les rapports du laboratoire (3 ans).</p>
      <Flash {...m} />

      {due.some((d) => d.left > 0) && (
        <section className="card warn">
          <b>À prélever ce mois</b>
          {due.filter((d) => d.left > 0).map((d) => <div key={d.id}>{d.label} : {d.left} prélèvement{d.left > 1 ? "s" : ""}</div>)}
        </section>
      )}

      <section className="card">
        <h2>En attente de résultat</h2>
        {pending.length === 0 ? <p className="meta">Aucun prélèvement en attente.</p> : pending.map((p) => {
          const germs = p.germs.split(",").map((g) => g.trim()).filter(Boolean);
          const list = germs.length ? germs : [""];
          return (
            <details key={p.id} style={{ marginTop: 10 }}>
              <summary>{p.target}<span className="meta"> · {p.germs || "germes à préciser"} · envoyé le {fr(p.sent_on)}</span></summary>
              <form action={addSampleResult}>
                <input type="hidden" name="sample_id" value={p.id} />
                {list.map((g, k) => (
                  <div key={k} style={{ marginTop: 10 }}>
                    {g ? <><b>{g}</b><input type="hidden" name="germ" value={g} /></> : <><label htmlFor={`g-${p.id}`}>Germe analysé</label><input id={`g-${p.id}`} name="germ" required /></>}
                    <div className="seg" style={{ marginTop: 6 }}>
                      <label><input type="radio" name={`conform_${k}`} value="oui" defaultChecked /> Conforme</label>
                      <label className="no"><input type="radio" name={`conform_${k}`} value="non" /> Non conforme</label>
                    </div>
                  </div>
                ))}
                <p className="hint">Critère de sécurité dépassé : lot non conforme, retrait s&apos;il est vendu. Critère d&apos;hygiène dépassé : corriger le procédé.</p>
                <div className="row">
                  <div><label htmlFor={`l-${p.id}`}>Laboratoire</label><input id={`l-${p.id}`} name="lab" defaultValue={p.lab} /></div>
                  <div><label htmlFor={`rr-${p.id}`}>N° du rapport</label><input id={`rr-${p.id}`} name="report_ref" /></div>
                </div>
                <Author id={`ar-${p.id}`} />
                <button className="btn" type="submit">Enregistrer le résultat</button>
              </form>
            </details>
          );
        })}
      </section>

      <section className="card">
        <h2>Nouveau prélèvement</h2>
        <form action={addSample}>
          <label htmlFor="plan_id">Analyse prévue dans le plan</label>
          <select id="plan_id" name="plan_id" defaultValue="">
            <option value="">Hors plan</option>
            {due.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <label htmlFor="batch_id">Lot prélevé (si produit)</label>
          <select id="batch_id" name="batch_id" defaultValue="">
            <option value="">Aucun (surface, eau…)</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
          </select>
          <label htmlFor="target">Produit ou surface</label>
          <input id="target" name="target" placeholder="ex. siphon de la fromagerie (facultatif si lot choisi)" />
          <label htmlFor="germs">Germes recherchés (séparés par des virgules)</label>
          <input id="germs" name="germs" placeholder="ex. Listeria, E. coli, staphylocoques" />
          <div className="row">
            <div><label htmlFor="sent_on">Envoyé le</label><input id="sent_on" name="sent_on" type="date" defaultValue={today()} /></div>
            <div><label htmlFor="slab">Laboratoire</label><input id="slab" name="lab" placeholder="ex. LDA 46" /></div>
          </div>
          <Author id="sample-author" />
          <button className="btn" type="submit">Noter le prélèvement</button>
        </form>
      </section>

      <section className="card" id="plan">
        <h2>Plan d&apos;analyses</h2>
        <p className="meta" style={{ marginTop: -4 }}>Quoi, quand, quel laboratoire : le rappel apparaît dans « Mes relevés ».</p>
        <ul className="list">
          {due.map((d) => (
            <li key={d.id}>
              <span><b>{d.label}</b><div className="meta">{Number(d.every_months) > 1 ? `1 tous les ${d.every_months} mois` : `${d.per_month} par mois`} · {d.done} fait{d.done > 1 ? "s" : ""} sur la période</div></span>
              <form action={archiveAnalysisPlan}><input type="hidden" name="id" value={d.id} /><button className="linkbtn" type="submit">Retirer</button></form>
            </li>
          ))}
        </ul>
        <details style={{ marginTop: 8 }}>
          <summary>Ajouter une analyse au plan</summary>
          <form action={addAnalysisPlan}>
            <label htmlFor="pl">Libellé</label>
            <input id="pl" name="label" placeholder="ex. Analyse mensuelle des palets" required />
            <div className="row">
              <div><label htmlFor="pk">Cible</label><select id="pk" name="target_kind" defaultValue="produit"><option value="produit">Produit fini</option><option value="surface">Surface</option></select></div>
              <div><label htmlFor="pm">Par période</label><input id="pm" name="per_month" inputMode="numeric" defaultValue="1" /></div>
            </div>
            <label htmlFor="pe">Période</label>
            <select id="pe" name="every_months" defaultValue="1">
              <option value="1">Chaque mois</option><option value="2">Tous les 2 mois</option><option value="3">Tous les 3 mois</option><option value="6">Tous les 6 mois</option><option value="12">Chaque année</option>
            </select>
            <label htmlFor="pg">Germes</label>
            <input id="pg" name="germs" placeholder="ex. Listeria, E. coli" />
            <button className="btn" type="submit">Ajouter au plan</button>
          </form>
        </details>
      </section>

      <details className="card">
        <summary>Saisir un résultat sans prélèvement</summary>
        <h2 style={{ marginTop: 12 }}>Nouveau résultat</h2>
        <form action={addAnalysis}>
          <div className="row">
            <div>
              <label htmlFor="sampled_on">Date de prélèvement</label>
              <input id="sampled_on" name="sampled_on" type="date" defaultValue={today()} />
            </div>
            <div>
              <label htmlFor="lab">Laboratoire</label>
              <input id="lab" name="lab" placeholder="ex. LDA 46" />
            </div>
          </div>
          <label htmlFor="target">Produit ou surface</label>
          <input id="target" name="target" placeholder="ex. Fromage frais, plan de travail, lait cru" required />
          <div className="row">
            <div>
              <label htmlFor="bc">N° de lot</label>
              <input id="bc" name="batch_code" placeholder="si produit" />
            </div>
            <div>
              <label htmlFor="germ">Germe recherché</label>
              <input id="germ" name="germ" list="germs" placeholder="ex. Listeria" required />
              <datalist id="germs">
                <option value="Listeria monocytogenes" />
                <option value="Salmonella" />
                <option value="E. coli" />
                <option value="Staphylocoques à coagulase positive" />
                <option value="Entérotoxines staphylococciques" />
                <option value="E. coli STEC" />
              </datalist>
            </div>
          </div>
          <label htmlFor="result">Résultat</label>
          <input id="result" name="result" placeholder="ex. non détecté dans 25 g, < 10 ufc/g" required />
          <label>Conclusion</label>
          <div className="seg">
            <label><input type="radio" name="conform" value="oui" defaultChecked /> Conforme</label>
            <label className="no"><input type="radio" name="conform" value="non" /> Non conforme</label>
          </div>
          <div className="row">
            <div>
              <label htmlFor="rr">N° du rapport</label>
              <input id="rr" name="report_ref" placeholder="facultatif" />
            </div>
            <div>
              <Author />
            </div>
          </div>
          <button className="btn" type="submit">Enregistrer le résultat</button>
        </form>
      </details>

      <section className="card">
        <h2>Historique</h2>
        {rows.length === 0 ? (
          <p className="meta">Aucune analyse enregistrée.</p>
        ) : (
          <ul className="list">
            {rows.map((a) => (
              <li key={a.id} className="block">
                <div className={a.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{a.germ}</b> · {a.target}
                    <div className="meta">
                      {fr(a.sampled_on)}{a.batch_code ? ` · lot ${a.batch_code}` : ""} · {a.result}{a.lab ? ` · ${a.lab}` : ""}{a.report_ref ? ` · rapport ${a.report_ref}` : ""}
                    </div>
                  </span>
                  <span className={a.conform ? "pill" : "pill bad"}>{a.conform ? "Conforme" : "Non conforme"}</span>
                </div>
                <CancelledNote at={a.cancelled_at} reason={a.cancel_reason} by={a.cancelled_by} />
                {!a.cancelled_at && <CancelForm table="analyses" id={a.id} back="/analyses" />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
