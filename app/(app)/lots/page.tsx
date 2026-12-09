import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { Flash } from "@/components/ui";

type Lot = { id: number; code: string; name: string; made_on: string; dlc: string; quantity: string; sales: number; cancelled_at: string | null };

export default async function Lots({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; erreur?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const like = `%${q}%`;
  // Recherche : numéro de lot, produit, matière première (saisie libre ou réception), client
  const lots = await all<Lot>(
    `SELECT b.id, b.code, r.name, b.made_on, b.dlc, b.quantity, b.cancelled_at,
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

  return (
    <>
      <h1>Lots et traçabilité</h1>
      <p className="sub">Tapez un numéro de lot, un produit, un lot de matière première ou un client.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <form className="card" action="/lots" style={{ display: "flex", gap: 8, padding: 10 }}>
        <input name="q" defaultValue={q} placeholder="ex. FR-2612, P-2207, Biocoop…" aria-label="Rechercher" />
        <button className="btn small" type="submit">Chercher</button>
      </form>
      {q && <p className="meta">{lots.length} lot{lots.length > 1 ? "s" : ""} trouvé{lots.length > 1 ? "s" : ""} pour « {q} ».</p>}

      <section className="card">
        {lots.length === 0 ? (
          <p className="meta">{q ? "Aucun lot ne correspond." : "Aucun lot pour l'instant."}</p>
        ) : (
          <ul className="list">
            {lots.map((l) => (
              <li key={l.id}>
                <Link href={`/lots/${l.id}`} className={`rowlink ${l.cancelled_at ? "cancelled" : ""}`}>
                  <span className="code">{l.code}</span>
                  <div className="meta">
                    {l.name} · {fr(l.made_on)}{l.quantity ? ` · ${l.quantity}` : ""} · {Number(l.sales)} vente{Number(l.sales) > 1 ? "s" : ""}
                  </div>
                </Link>
                <span className="pill grey">DLC {fr(l.dlc)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Link href="/ventes" className="btn ghost">Ventes et clients</Link>
    </>
  );
}
