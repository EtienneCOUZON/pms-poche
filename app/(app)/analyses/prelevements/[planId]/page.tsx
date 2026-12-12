import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { addDays, fr, today } from "@/lib/dates";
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
  // Analyse produit ou vérification de la DLC : on choisit le lot prélevé (lots récents, du produit s'il est précisé)
  const withLot = p.target_kind !== "surface";
  const lots = withLot
    ? await all<{ id: number; code: string; name: string; made_on: string; dlc: string }>(
        `SELECT b.id, b.code, r.name, b.made_on, b.dlc FROM batches b JOIN recipes r ON r.id = b.recipe_id
         WHERE b.user_id = ? AND b.cancelled_at IS NULL AND b.made_on >= ? AND (? IS NULL OR b.recipe_id = ?)
         ORDER BY b.made_on DESC, b.id DESC LIMIT 60`,
        [s.uid, addDays(today(), -120), p.recipe_id, p.recipe_id],
      )
    : [];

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
              {withLot && (
                <>
                  <label htmlFor={`${k}-l`}>Lot prélevé</label>
                  {lots.length ? (
                    <select id={`${k}-l`} name="batch_id" defaultValue="">
                      <option value="">Choisir le lot</option>
                      {lots.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} · {p.recipe_id ? "" : `${b.name} · `}fabriqué le {fr(b.made_on)}{p.target_kind === "dlc" ? ` · DLC ${fr(b.dlc)}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="meta">Aucun lot récent{p.recipe ? ` de ${p.recipe}` : ""} : enregistrez d&apos;abord une fabrication.</p>
                  )}
                  {p.target_kind === "dlc" && <p className="hint" style={{ marginTop: 4 }}>Le lot est analysé à sa date limite (J final), conservé dans les conditions de l&apos;étiquette.</p>}
                </>
              )}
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
