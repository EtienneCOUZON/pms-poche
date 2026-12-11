import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fr } from "@/lib/dates";
import { FATES, NC_CATEGORIES, SOURCES } from "@/lib/ref";
import { LEVEL_TEXT } from "@/lib/nc";
import { updateNC } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";
import DdppBox from "@/components/DdppBox";
import BatchPicker from "@/components/BatchPicker";
import { all } from "@/lib/db";
import Link from "next/link";

type NC = {
  id: number; source: string; description: string; batch_codes: string; action: string; product_fate: string; ddpp: string;
  author: string; created_at: string; closed_at: string | null;
  category: string; level: number; products_where: string; danger: string; prevention: string;
};

export default async function NCDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const n = await one<NC>("SELECT * FROM nonconformities WHERE id = ? AND user_id = ?", [Number(id), s.uid]);
  if (!n) notFound();
  const closed = !!n.closed_at;
  const linked = await all<{ id: number; code: string; name: string }>(
    `SELECT b.id, b.code, r.name FROM nonconformity_batches nb JOIN batches b ON b.id = nb.batch_id JOIN recipes r ON r.id = b.recipe_id
     WHERE nb.nc_id = ? AND nb.user_id = ? ORDER BY b.made_on, b.id`,
    [n.id, s.uid],
  );

  return (
    <>
      <Back href="/non-conformites" label="Non-conformités" />
      <h1>Non-conformité n° {n.id}</h1>
      <p className="sub">
        {NC_CATEGORIES[n.category] ?? SOURCES[n.source] ?? n.source} · niveau {n.level} · ouverte le {fr(n.created_at)}{n.author ? ` par ${n.author}` : ""}
        {closed ? ` · clôturée le ${fr(n.closed_at)}` : ""}
      </p>
      <Flash {...m} />

      <section className="card">
        <h2>Ce qui s&apos;est passé</h2>
        <p style={{ margin: 0 }}>{n.description}</p>
        {linked.length > 0 && (
          <p style={{ margin: "10px 0 0" }}>
            <span className="meta">Lots concernés : </span>
            {linked.map((l, i) => (
              <span key={l.id}>{i > 0 && ", "}<Link href={`/lots/${l.id}`}><b>{l.code}</b></Link> <span className="meta">({l.name})</span></span>
            ))}
          </p>
        )}
        {n.prevention && <p className="meta">Pour que ça ne recommence pas : {n.prevention}</p>}
      </section>

      <section className={n.level >= 2 ? "card warn" : "card soft"}>
        <b>Niveau {n.level}</b>
        <div>{LEVEL_TEXT[n.level] ?? LEVEL_TEXT[1]}</div>
      </section>

      <section className="card">
        <form action={updateNC}>
          <input type="hidden" name="id" value={n.id} />
          <fieldset disabled={closed} style={{ border: 0, padding: 0, margin: 0 }}>
            <label>Lot(s) concerné(s)</label>
            <BatchPicker selected={linked.map((l) => Number(l.id))} />
            <label htmlFor="action">Action corrective (et ce qui évitera que ça recommence)</label>
            <textarea id="action" name="action" defaultValue={n.action} />
            <label htmlFor="fate">Devenir du produit</label>
            <select id="fate" name="product_fate" defaultValue={n.product_fate}>
              <option value="">Choisir…</option>
              {Object.entries(FATES).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <label htmlFor="ddpp">Signalement à la DDPP</label>
            <input id="ddpp" name="ddpp" defaultValue={n.ddpp} placeholder="ex. non nécessaire / signalé le 10/12 par formulaire en ligne" />
            {!closed && (
              <div className="row">
                <button className="btn ghost" type="submit" name="close" value="0">Enregistrer</button>
                <button className="btn" type="submit" name="close" value="1">Clôturer</button>
              </div>
            )}
          </fieldset>
        </form>
      </section>

      {!closed && <DdppBox />}
    </>
  );
}
