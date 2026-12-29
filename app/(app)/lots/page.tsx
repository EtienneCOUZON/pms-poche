import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { Flash } from "@/components/ui";
import { pendingPoints } from "@/lib/points";

type Lot = {
  id: number; code: string; name: string; made_on: string; dlc: string; quantity: string; sales: number; cancelled_at: string | null;
  blocked: number; sold_out: number; stock: number | null;
};

export default async function Lots({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; ok?: string; erreur?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const filt = sp.f === "bloques" || sp.f === "epuises" || sp.f === "tous" ? sp.f : "stock";
  const like = `%${q}%`;
  // Recherche : numéro de lot, produit, matière première (saisie libre ou réception), client
  const lots = await all<Lot>(
    `SELECT b.id, b.code, r.name, b.made_on, b.dlc, b.quantity, b.cancelled_at, b.blocked, b.sold_out,
       CASE WHEN b.qty_made IS NULL THEN NULL ELSE b.qty_made
         - COALESCE((SELECT SUM(m.quantity) FROM stock_moves m WHERE m.batch_id = b.id AND m.cancelled_at IS NULL AND m.kind != 'inventaire'), 0)
         - COALESCE((SELECT SUM(x.qty_num) FROM sales x WHERE x.batch_id = b.id AND x.cancelled_at IS NULL), 0) END AS stock,
       (SELECT COUNT(*) FROM sales sa WHERE sa.batch_id = b.id AND sa.cancelled_at IS NULL) AS sales
     FROM batches b JOIN recipes r ON r.id = b.recipe_id
     WHERE b.user_id = ?
       AND (? = '' OR b.code LIKE ? OR r.name LIKE ? OR b.raw_lots LIKE ?
         OR EXISTS (SELECT 1 FROM batch_inputs bi JOIN receptions re ON re.id = bi.reception_id
                    WHERE bi.batch_id = b.id AND (re.lot LIKE ? OR re.product LIKE ?))
         OR EXISTS (SELECT 1 FROM sales sa JOIN clients c ON c.id = sa.client_id WHERE sa.batch_id = b.id AND c.name LIKE ?))
     ORDER BY b.made_on DESC, b.id DESC LIMIT 200`,
    [s.uid, q, like, like, like, like, like, like],
  );

  const pending = await pendingPoints(s.uid);
  const toMeasure = new Set(pending.map((p) => p.batch_id));
  const empty = (l: Lot) => !!l.sold_out || (l.stock !== null && l.stock <= 0);
  const shown =
    q || filt === "tous" ? lots
    : filt === "bloques" ? lots.filter((l) => l.blocked)
    : filt === "epuises" ? lots.filter((l) => !l.cancelled_at && empty(l))
    : lots.filter((l) => !l.cancelled_at && !l.blocked && !empty(l));

  return (
    <>
      <h1>Mes lots</h1>
      <p className="sub">De la matière première au client, chaque lot est relié.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <div className="tiles" style={{ marginBottom: 14 }}>
        <Link href="/entree" className="tile"><span className="n">Arrivée</span><b>Entrée</b><span>Lait, ingrédients, emballages</span></Link>
        <Link href="/fabrication" className="tile"><span className="n">Production</span><b>Fabrication</b><span>Crée le lot et la DLC</span></Link>
        <Link href="/sortie" className="tile"><span className="n">Départ</span><b>Sortie</b><span>Vente, perte, don</span></Link>
        <Link href="/etiquettes" className="tile"><span className="n">Impression</span><b>Étiquettes</b><span>Planche A4 d&apos;un lot</span></Link>
      </div>
      <p className="meta" style={{ margin: "0 0 6px" }}>Tapez un numéro de lot, un produit, un lot de matière première ou un client.</p>
      <form className="card" action="/lots" style={{ display: "flex", gap: 8, padding: 10 }}>
        <input name="q" defaultValue={q} placeholder="ex. FR-2612, P-2207, Biocoop…" aria-label="Rechercher" />
        <button className="btn small" type="submit">Chercher</button>
      </form>
      {q && <p className="meta">{lots.length} lot{lots.length > 1 ? "s" : ""} trouvé{lots.length > 1 ? "s" : ""} pour « {q} ».</p>}
      {!q && (
        <div className="seglist" aria-label="Filtre">
          <Link href="/lots" className={filt === "stock" ? "on" : ""}>En stock</Link>
          <Link href="/lots?f=epuises" className={filt === "epuises" ? "on" : ""}>Épuisés</Link>
          <Link href="/lots?f=bloques" className={filt === "bloques" ? "on" : ""}>Bloqués</Link>
          <Link href="/lots?f=tous" className={filt === "tous" ? "on" : ""}>Tous</Link>
        </div>
      )}

      <section className="card">
        {shown.length === 0 ? (
          <p className="meta">{q ? "Aucun lot ne correspond." : "Aucun lot pour ce filtre."}</p>
        ) : (
          <ul className="list">
            {shown.map((l) => (
              <li key={l.id}>
                <Link href={`/lots/${l.id}`} className={`rowlink ${l.cancelled_at ? "cancelled" : ""}`}>
                  <span className="code">{l.code}</span>
                  <div className="meta">
                    {l.name} · {fr(l.made_on)}{l.stock !== null ? ` · ${l.stock} en stock` : l.quantity ? ` · ${l.quantity}` : ""} · {Number(l.sales)} vente{Number(l.sales) > 1 ? "s" : ""}
                  </div>
                </Link>
                {toMeasure.has(l.id) && !l.cancelled_at ? <span className="pill todo">Mesure à faire</span> : l.blocked ? <span className="pill bad">Bloqué</span> : empty(l) ? <span className="pill grey">Épuisé</span> : <span className="pill grey">DLC {fr(l.dlc)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card">
        <h2>Les enregistrements points critiques en cours</h2>
        {pending.length === 0 ? (
          <p className="meta">Aucun : tous les lots récents ont leurs points critiques enregistrés.</p>
        ) : (
          <div className="rl-list">
            {pending.map((l) => (
              <Link key={l.batch_id} href={`/lots/${l.batch_id}#points`} className="rl todo">
                <span className="tx">
                  <b>{l.recipe} · lot {l.code}</b>
                  <span className="meta">{l.points.map((p) => p.name).join(", ")} · {l.done} sur {l.total} enregistré{l.done > 1 ? "s" : ""}</span>
                </span>
                <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </Link>
            ))}
          </div>
        )}
      </section>
      <Link href="/ventes" className="btn ghost">Ventes et clients</Link>
    </>
  );
}
