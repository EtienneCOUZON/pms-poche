import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { recordCriticalPoint } from "@/app/actions/saisies";
import { pendingPoints, type PendingPoint } from "@/lib/points";
import { Author, Back, Flash, type Msg } from "@/components/ui";

type Rec = { id: number; code: string; name: string; unit: string; value: number; conform: number; action: string; author: string; created_at: string };

const lim = (c: { min_val: number | null; max_val: number | null }) =>
  [c.min_val !== null ? `mini ${num(c.min_val)}` : "", c.max_val !== null ? `maxi ${num(c.max_val)}` : ""].filter(Boolean).join(" · ");

/** Enregistrements des points critiques d'un produit : les lots qui attendent un contrôle, puis l'historique */
export default async function PointsCritiques({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const r = await one<{ id: number; name: string }>("SELECT id, name FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(id), s.uid]);
  if (!r) notFound();
  const here = `/recettes/${r.id}/points`;
  const [lots, nPoints, history] = await Promise.all([
    pendingPoints(s.uid, r.id),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM recipe_checks WHERE recipe_id = ? AND user_id = ?", [r.id, s.uid]),
    all<Rec>(
      `SELECT bc.id, b.code, bc.name, bc.unit, bc.value, bc.conform, bc.action, bc.author, bc.created_at
       FROM batch_checks bc JOIN batches b ON b.id = bc.batch_id
       WHERE bc.user_id = ? AND b.recipe_id = ? ORDER BY b.made_on DESC, bc.id DESC LIMIT 40`,
      [s.uid, r.id],
    ),
  ]);

  const PointForm = ({ batch, p }: { batch: number; p: PendingPoint }) => {
    const k = `pc-${batch}-${p.check_id}`;
    return (
      <form id={k} action={recordCriticalPoint} className="vrow ptform">
        <input type="hidden" name="batch_id" value={batch} />
        <input type="hidden" name="check_id" value={p.check_id} />
        <input type="hidden" name="back" value={here} />
        <b>{p.name}</b>
        {lim(p) && <p className="meta" style={{ margin: "2px 0 0" }}>{lim(p)}{p.unit ? ` ${p.unit}` : ""}</p>}
        <label htmlFor={`${k}-v`}>Valeur mesurée{p.unit ? ` (${p.unit})` : ""}</label>
        <input id={`${k}-v`} name="value" inputMode="decimal" required />
        <label htmlFor={`${k}-x`}>Si hors limites : action corrective</label>
        <input id={`${k}-x`} name="action" placeholder={p.action || "ex. recommencer, lot déclassé"} defaultValue="" />
        <Author id={`${k}-a`} />
        <button className="btn" type="submit">Enregistrer</button>
      </form>
    );
  };

  return (
    <>
      <Back href={`/recettes/${r.id}`} label={r.name} />
      <h1>Enregistrements des points critiques</h1>
      <p className="sub">{r.name}</p>
      <Flash {...m} />

      {Number(nPoints?.n ?? 0) === 0 ? (
        <section className="card">
          <p className="meta">Ce produit n&apos;a pas encore de point critique à contrôler.</p>
          <Link href={`/recettes/${r.id}`} className="btn ghost">Définir les points critiques</Link>
        </section>
      ) : lots.length === 0 ? (
        <section className="card">
          <p className="meta">Aucun enregistrement en cours : tous les lots récents sont contrôlés.</p>
        </section>
      ) : (
        lots.map((l) => (
          <section key={l.batch_id} className="card" id={`lot-${l.batch_id}`}>
            <h2>Lot <Link href={`/lots/${l.batch_id}`}>{l.code}</Link></h2>
            <p className="meta" style={{ marginTop: -4 }}>Fabriqué le {fr(l.made_on)} · {l.done} sur {l.total} enregistré{l.done > 1 ? "s" : ""}</p>
            {l.points.map((p) => <PointForm key={p.check_id} batch={l.batch_id} p={p} />)}
          </section>
        ))
      )}

      {history.length > 0 && (
        <section className="card">
          <h2>Derniers enregistrements</h2>
          <ul className="list">
            {history.map((h) => (
              <li key={h.id}>
                <div>
                  <b>{h.code}</b> · {h.name}
                  <div className="meta">
                    {num(h.value)} {h.unit}{h.created_at ? ` · ${fr(h.created_at.slice(0, 10))}` : ""}{h.author ? ` · ${h.author}` : ""}{h.action ? ` · ${h.action}` : ""}
                  </div>
                </div>
                {h.conform ? <span className="pill">Conforme</span> : <span className="pill bad">Hors limites</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
