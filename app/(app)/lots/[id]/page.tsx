import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";
import SaleForm from "@/components/SaleForm";
import { lotBilan } from "@/lib/stock";
import { MOVE_KINDS } from "@/lib/ref";
import { addMove, setSoldOut, toggleBlock } from "@/app/actions/plan";
import { Author } from "@/components/ui";

type Lot = {
  id: number; code: string; made_on: string; dlc: string; quantity: string; raw_lots: string; notes: string; author: string;
  created_at: string; cancelled_at: string | null; cancel_reason: string | null; name: string; dlc_type: string;
  blocked: number; sold_out: number; qty_made: number | null; milk_l: number | null; cancelled_by: string;
};
type Input = { id: number; product: string; lot: string; supplier: string; created_at: string };
type Check = { name: string; unit: string; value: number; conform: number; min_val: number | null; max_val: number | null };
type Sale = {
  id: number; client: string; address: string; distance_km: number | null; sold_on: string; quantity: string; temp: number | null;
  author: string; cancelled_at: string | null; cancel_reason: string | null;
};
type NC = { id: number; description: string; closed_at: string | null; created_at: string };

export default async function LotDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Msg }) {
  const s = await requireUser();
  const { id } = await params;
  const m = await searchParams;
  const lot = await one<Lot>(
    `SELECT b.*, r.name, r.dlc_type FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.id = ? AND b.user_id = ?`,
    [Number(id), s.uid],
  );
  if (!lot) notFound();
  const [inputs, checks, sales, ncs, clients] = await Promise.all([
    all<Input>(
      `SELECT re.id, re.product, re.lot, su.name AS supplier, re.created_at FROM batch_inputs bi
       JOIN receptions re ON re.id = bi.reception_id JOIN suppliers su ON su.id = re.supplier_id WHERE bi.batch_id = ? AND bi.user_id = ?`,
      [lot.id, s.uid],
    ),
    all<Check>("SELECT name, unit, value, conform, min_val, max_val FROM batch_checks WHERE batch_id = ? AND user_id = ?", [lot.id, s.uid]),
    all<Sale>(
      `SELECT sa.id, c.name AS client, c.address, c.distance_km, sa.sold_on, sa.quantity, sa.temp, sa.author, sa.cancelled_at, sa.cancel_reason
       FROM sales sa JOIN clients c ON c.id = sa.client_id WHERE sa.batch_id = ? AND sa.user_id = ? ORDER BY sa.sold_on DESC, sa.id DESC`,
      [lot.id, s.uid],
    ),
    all<NC>(`SELECT n.id, n.description, n.closed_at, n.created_at FROM nonconformities n
       JOIN nonconformity_batches nb ON nb.nc_id = n.id WHERE n.user_id = ? AND nb.batch_id = ? ORDER BY n.id DESC`,
      [s.uid, lot.id]),
    all<{ id: number; name: string }>("SELECT id, name FROM clients WHERE user_id = ? ORDER BY name", [s.uid]),
  ]);
  const bilan = lot.qty_made ? await lotBilan(s.uid, lot.id) : null;
  const active = sales.filter((x) => !x.cancelled_at);
  const here = `/lots/${lot.id}`;
  // Épuisé : marqué à la main, ou stock chiffré tombé à zéro
  const soldOut = !!lot.sold_out || (bilan !== null && bilan.theoretical <= 0);

  return (
    <>
      <Link href="/lots" className="back-link">← Mes lots</Link>
      <h1 className={lot.cancelled_at ? "cancelled" : ""}>{lot.code}</h1>
      <p className="sub">{lot.name}</p>
      <Flash {...m} />
      <CancelledNote at={lot.cancelled_at} reason={lot.cancel_reason} by={lot.cancelled_by} />
      {lot.blocked ? <p className="flash err">Lot bloqué : il n&apos;est plus proposé à la vente.</p> : null}

      <section className="card">
        <div className="stats">
          <div className="stat"><span>Fabriqué le</span><b>{fr(lot.made_on)}</b></div>
          <div className="stat"><span>{lot.dlc_type}</span><b>{fr(lot.dlc)}</b></div>
        </div>
        {!lot.cancelled_at && (
          <form action={setSoldOut} className="lotstatus">
            <input type="hidden" name="id" value={lot.id} />
            <input type="hidden" name="back" value={here} />
            <span>Statut</span>
            <b className={`pill ${soldOut ? "grey" : ""}`}>{soldOut ? "Épuisé" : "En stock"}</b>
            <input type="hidden" name="sold_out" value={lot.sold_out ? "0" : "1"} />
            {/* Épuisé parce que tout est sorti (stock chiffré à zéro) : rien à basculer */}
            {soldOut && !lot.sold_out ? (
              <span className="meta" style={{ marginLeft: "auto" }}>Tout est sorti</span>
            ) : (
              <button className="btn small ghost" type="submit">{lot.sold_out ? "Remettre en stock" : "Passer en épuisé"}</button>
            )}
          </form>
        )}
        <ul className="list" style={{ marginTop: 12 }}>
          {lot.quantity && <li><span className="meta">Quantité</span><span>{lot.quantity}</span></li>}
          {checks.map((c, i) => (
            <li key={i}>
              <span className="meta">{c.name}</span>
              <span className={c.conform ? "pill" : "pill bad"}>{num(c.value)} {c.unit}</span>
            </li>
          ))}
          <li className="block">
            <span className="meta">Matières premières</span>
            {inputs.map((x) => (
              <div key={x.id}>
                {x.product} <span className="meta">· {x.supplier}{x.lot ? ` · lot ${x.lot}` : ""}</span>
              </div>
            ))}
            {lot.raw_lots && <div style={{ whiteSpace: "pre-line" }}>{lot.raw_lots}</div>}
            {inputs.length === 0 && !lot.raw_lots && <div>Non renseignées</div>}
          </li>
          {lot.notes && <li className="block"><span className="meta">Remarques</span><div>{lot.notes}</div></li>}
          <li><span className="meta">Saisi le</span><span>{fr(lot.created_at)}{lot.author ? ` par ${lot.author}` : ""}</span></li>
        </ul>
        {!lot.cancelled_at && <Link href={`/etiquette/${lot.id}`} className="btn">Imprimer les étiquettes</Link>}
      </section>

      {bilan && (
        <section className="card">
          <h2>Bilan du lot</h2>
          <p className="meta" style={{ marginTop: -4 }}>Chaque mouvement est noté avec son auteur</p>
          <ul className="list">
            <li><span>Fabriqués</span><b>{bilan.made}</b></li>
            {bilan.moves.map((m) => <li key={m.kind}><span>{m.label}</span><b>−{m.qty}</b></li>)}
            {bilan.pro > 0 && <li><span>Clients professionnels</span><b>−{bilan.pro}</b></li>}
            <li><span><b>Stock théorique</b></span><b>{bilan.theoretical}</b></li>
          </ul>
          {lot.milk_l ? <p className="hint">Rendement : {num(Math.round((Number(lot.milk_l) / bilan.made) * 100) / 100)} L par pièce.</p> : null}
          {bilan.inventory && (
            <div className={bilan.gap ? "stat bad" : "stat"} style={{ marginTop: 10 }}>
              <span>Inventaire du {fr(bilan.inventory.at.slice(0, 10))} : {bilan.inventory.qty}</span>
              <b>{bilan.gap ? `Écart de ${bilan.gap > 0 ? "+" : ""}${bilan.gap}` : "Aucun écart"}</b>
            </div>
          )}
          {!lot.cancelled_at && (
            <details style={{ marginTop: 12 }}>
              <summary>Noter un mouvement</summary>
              <form action={addMove}>
                <input type="hidden" name="batch_id" value={lot.id} />
                <input type="hidden" name="back" value={here} />
                <label htmlFor="mv-kind">Type</label>
                <select id="mv-kind" name="kind" defaultValue="casse">
                  {Object.entries(MOVE_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <label htmlFor="mv-qty">Quantité (pour un inventaire : le nombre compté)</label>
                <input id="mv-qty" name="quantity" inputMode="numeric" required />
                <Author id="mv-author" />
                <button className="btn" type="submit">Enregistrer le mouvement</button>
              </form>
            </details>
          )}
        </section>
      )}

      {ncs.length > 0 && (
        <section className="card">
          <h2>Non-conformités liées</h2>
          <ul className="list">
            {ncs.map((n) => (
              <li key={n.id}>
                <Link href={`/non-conformites/${n.id}`} className="rowlink">
                  {n.description}
                  <div className="meta">{fr(n.created_at)}</div>
                </Link>
                <span className={n.closed_at ? "pill" : "pill bad"}>{n.closed_at ? "Clôturée" : "Ouverte"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Clients servis avec ce lot</h2>
        {sales.length === 0 ? (
          <p className="meta">Aucune vente notée pour ce lot.</p>
        ) : (
          <ul className="list">
            {sales.map((x) => (
              <li key={x.id} className="block">
                <div className={x.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{x.client}</b>{x.quantity ? <span className="meta"> · {x.quantity}</span> : null}
                    <div className="meta">{fr(x.sold_on)}{x.temp !== null ? ` · ${num(x.temp)} °C` : ""}{x.author ? ` · ${x.author}` : ""}</div>
                  </span>
                  {!x.cancelled_at && <Link href={`/bl/${x.id}`} className="btn small ghost">Bon de livraison</Link>}
                </div>
                <CancelledNote at={x.cancelled_at} reason={x.cancel_reason} />
                {!x.cancelled_at && <CancelForm table="sales" id={x.id} back={here} />}
              </li>
            ))}
          </ul>
        )}
        {!lot.cancelled_at && (
          <details style={{ marginTop: 12 }}>
            <summary>Ajouter une vente de ce lot</summary>
            <SaleForm batchId={lot.id} clients={clients.map((c) => ({ id: c.id, label: c.name }))} back={here} />
          </details>
        )}
      </section>

      <section className="card soft">
        <h2>Retrait-rappel de ce lot</h2>
        <p className="meta" style={{ marginTop: -4 }}>
          À utiliser si ce lot présente un risque : prévenez ces clients, et signalez-le à la DDPP (voir Non-conformités).
          Tout rappel de produit alimentaire se déclare aussi sur le site public RappelConso.
        </p>
        {active.length === 0 ? (
          <p className="meta">Aucun client livré : le lot est encore chez vous.</p>
        ) : (
          <table>
            <thead><tr><th>Client</th><th>Adresse</th><th>Date</th><th>Quantité</th></tr></thead>
            <tbody>
              {active.map((x) => (
                <tr key={x.id}><td>{x.client}</td><td>{x.address}</td><td>{fr(x.sold_on)}</td><td>{x.quantity}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {!lot.cancelled_at && (
        <form action={toggleBlock}>
          <input type="hidden" name="id" value={lot.id} />
          <input type="hidden" name="blocked" value={lot.blocked ? "0" : "1"} />
          <button className={lot.blocked ? "btn ghost" : "btn danger"} type="submit">{lot.blocked ? "Débloquer le lot" : "Bloquer le lot"}</button>
        </form>
      )}
      {!lot.cancelled_at && <CancelForm table="batches" id={lot.id} back={here} />}
    </>
  );
}
