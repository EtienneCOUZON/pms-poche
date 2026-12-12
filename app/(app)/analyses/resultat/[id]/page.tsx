import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr } from "@/lib/dates";
import { addSampleResult } from "@/app/actions/plan";
import { planInfo, runPoints, type Run } from "@/lib/analyses";
import { Author, Back, Flash, type Msg } from "@/components/ui";
import { AnalysisSummary, DonePoints } from "@/components/AnalysisSummary";

/** Résultat d'analyse attendu : l'analyse et ses prélèvements (lecture seule), puis le rapport et la validation */
export default async function Resultat({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const sm = await one<Run>(
    "SELECT id, plan_id, target, germs, lab, sent_on, status, notes FROM samples WHERE id = ? AND user_id = ? AND cancelled_at IS NULL",
    [Number(id), s.uid],
  );
  if (!sm) notFound();
  const p = sm.plan_id ? await planInfo(s.uid, sm.plan_id) : null;
  const pts = await runPoints(s.uid, sm.id);
  const germs = sm.germs.split(",").map((g) => g.trim()).filter(Boolean);
  const list = germs.length ? germs : [""];
  const res = await all<{ id: number; germ: string; conform: number; report_ref: string; lab: string }>(
    "SELECT id, germ, conform, report_ref, lab FROM analyses WHERE user_id = ? AND sample_id = ? AND cancelled_at IS NULL ORDER BY id",
    [s.uid, sm.id],
  );

  return (
    <>
      <Back href="/" label="Relevés du jour" />
      <span className="cat">Contrôle et analyse</span>
      <h1>{sm.target}</h1>
      <Flash {...m} />

      <section className="card soft">
        <AnalysisSummary p={{ target_kind: p?.target_kind ?? "", every_months: p?.every_months ?? 0, germs: sm.germs, lab: sm.lab, description: p?.description ?? "", recipe: p?.recipe ?? null }} />
        <p className="meta" style={{ margin: "8px 0 0" }}>Prélèvements terminés le {fr(sm.sent_on)}</p>
      </section>

      {pts.length > 0 && (
        <section className="card">
          <h2>Prélèvements effectués</h2>
          <DonePoints pts={pts} />
        </section>
      )}

      <section className="card">
        <h2>Rapport d&apos;analyse</h2>
        {sm.status !== "attente" ? (
          <>
            <ul className="ptdone">
              {res.map((r) => (
                <li key={r.id} className={r.conform ? "ok" : "ko"}>
                  <span className="mk" aria-hidden="true">{r.conform ? "✓" : "✗"}</span>
                  <span><b>{r.germ}</b><small>{r.conform ? "Conforme" : "Non conforme"}{r.lab ? ` · ${r.lab}` : ""}{r.report_ref ? ` · rapport ${r.report_ref}` : ""}</small></span>
                </li>
              ))}
            </ul>
            {sm.notes && <p className="meta" style={{ margin: 0 }}>{sm.notes}</p>}
          </>
        ) : (
          <form action={addSampleResult}>
            <input type="hidden" name="sample_id" value={sm.id} />
            <input type="hidden" name="back" value="/" />
            {list.map((g, k) => (
              <div key={k} style={{ marginTop: 10 }}>
                {g ? <><b>{g}</b><input type="hidden" name="germ" value={g} /></> : <><label htmlFor="g0">Germe analysé</label><input id="g0" name="germ" required /></>}
                <div className="seg" style={{ marginTop: 6 }}>
                  <label><input type="radio" name={`conform_${k}`} value="oui" defaultChecked /> Conforme</label>
                  <label className="no"><input type="radio" name={`conform_${k}`} value="non" /> Non conforme</label>
                </div>
              </div>
            ))}
            <div className="row">
              <div><label htmlFor="lab">Laboratoire</label><input id="lab" name="lab" defaultValue={sm.lab} /></div>
              <div><label htmlFor="rr">N° du rapport</label><input id="rr" name="report_ref" /></div>
            </div>
            <label htmlFor="notes">Commentaire</label>
            <input id="notes" name="notes" placeholder="facultatif" />
            <Author id="res-a" />
            <button className="btn" type="submit">Valider l&apos;analyse</button>
          </form>
        )}
      </section>
    </>
  );
}
