import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { validateSamplePoint } from "@/app/actions/plan";
import { isDone, openRun, planInfo, planPoints, runPoints } from "@/lib/analyses";
import { analysesDue } from "@/lib/tasks";
import { Author, Back, Flash, type Msg } from "@/components/ui";
import { AnalysisSummary, DonePoints } from "@/components/AnalysisSummary";

/** Prélèvements d'une analyse : la liste, et pour chacun un commentaire, fait ou non, valider */
export default async function Prelevements({ params, searchParams }: { params: Promise<{ planId: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { planId } = await params;
  const m = await searchParams;
  const p = await planInfo(s.uid, Number(planId));
  if (!p) notFound();
  const points = await planPoints(s.uid, p);
  const runIt = await openRun(s.uid, p.id);
  const done = runIt ? await runPoints(s.uid, runIt.id) : [];
  const todo = points.filter((x) => !isDone(x, done));
  const due = (await analysesDue(s.uid)).find((d) => d.id === p.id);
  const nothing = !runIt && (!due || due.left <= 0);

  return (
    <>
      <Back href="/" label="Relevés du jour" />
      <span className="cat">Contrôle et analyse</span>
      <h1>{p.label}</h1>
      <Flash {...m} />

      <section className="card soft">
        <AnalysisSummary p={p} />
      </section>

      <section className="card">
        <h2>Prélèvements à effectuer</h2>
        <p className="meta" style={{ marginTop: -4 }}>{done.length} sur {points.length} validé{done.length > 1 ? "s" : ""}. Validez-les un par un.</p>
        {nothing && <p className="meta">Rien à prélever sur cette période : l&apos;analyse est déjà faite.</p>}
        {done.length > 0 && <DonePoints pts={done} />}
        {!nothing && todo.map((x) => {
          const k = `p-${x.id ?? 0}`;
          return (
            <form key={k} id={k} action={validateSamplePoint} className="vrow ptform">
              <input type="hidden" name="plan_id" value={p.id} />
              <input type="hidden" name="point_id" value={x.id ?? ""} />
              <b>{x.label}</b>
              {x.description && <p className="meta" style={{ margin: "2px 0 0" }}>{x.description}</p>}
              <div className="seg" style={{ marginTop: 10 }}>
                <label><input type="radio" name="fait" value="oui" defaultChecked /> Fait</label>
                <label className="no"><input type="radio" name="fait" value="non" /> Non fait</label>
              </div>
              <label htmlFor={`${k}-c`}>Commentaire</label>
              <input id={`${k}-c`} name="comment" placeholder="facultatif si fait" />
              <Author id={`${k}-a`} />
              <button className="btn" type="submit">Valider</button>
            </form>
          );
        })}
      </section>
    </>
  );
}
