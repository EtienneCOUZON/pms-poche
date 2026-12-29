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
import TempInput from "@/components/TempInput";
import { correctCriticalPoint, recordCriticalPoint } from "@/app/actions/saisies";
import { lotPendingPoints } from "@/lib/points";

const lim = (c: { min_val: number | null; max_val: number | null; unit: string }) =>
  [c.min_val !== null ? `mini ${num(c.min_val)}` : "", c.max_val !== null ? `maxi ${num(c.max_val)}` : ""].filter(Boolean).join(" · ") + (c.unit && (c.min_val !== null || c.max_val !== null) ? ` ${c.unit}` : "");

type Lot = {
  id: number; code: string; made_on: string; dlc: string; quantity: string; raw_lots: string; notes: string; author: string;
  created_at: string; cancelled_at: string | null; cancel_reason: string | null; name: string; dlc_type: string;
  blocked: number; sold_out: number; qty_made: number | null; milk_l: number | null; cancelled_by: string;
};
type Input = { id: number; product: string; lot: string; supplier: string; created_at: string };
type Check = {
  id: number; name: string; unit: string; value: number; conform: number; min_val: number | null; max_val: number | null;
  action: string; author: string; created_at: string; corrections: string;
};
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
  const [inputs, checks, sales, ncs, clients, pending] = await Promise.all([
    all<Input>(
      `SELECT re.id, re.product, re.lot, su.name AS supplier, re.created_at FROM batch_inputs bi
       JOIN receptions re ON re.id = bi.reception_id JOIN suppliers su ON su.id = re.supplier_id WHERE bi.batch_id = ? AND bi.user_id = ?`,
      [lot.id, s.uid],
    ),
    all<Check>(
      "SELECT id, name, unit, value, conform, min_val, max_val, action, author, created_at, corrections FROM batch_checks WHERE batch_id = ? AND user_id = ? ORDER BY id",
      [lot.id, s.uid],
    ),
    all<Sale>(
      `SELECT sa.id, c.name AS client, c.address, c.distance_km, sa.sold_on, sa.quantity, sa.temp, sa.author, sa.cancelled_at, sa.cancel_reason
       FROM sales sa JOIN clients c ON c.id = sa.client_id WHERE sa.batch_id = ? AND sa.user_id = ? ORDER BY sa.sold_on DESC, sa.id DESC`,
      [lot.id, s.uid],
    ),
    all<NC>(`SELECT n.id, n.description, n.closed_at, n.created_at FROM nonconformities n
       JOIN nonconformity_batches nb ON nb.nc_id = n.id WHERE n.user_id = ? AND nb.batch_id = ? ORDER BY n.id DESC`,
      [s.uid, lot.id]),
    all<{ id: number; name: string }>("SELECT id, name FROM clients WHERE user_id = ? ORDER BY name", [s.uid]),
    lotPendingPoints(s.uid, lot.id),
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

      {(checks.length > 0 || pending.length > 0) && (
        <section className="card" id="points">
          <h2>Points critiques</h2>
          {pending.length > 0 && (
            <p className="meta" style={{ marginTop: -4 }}>
              {pending.length === 1 ? "1 mesure à faire : saisissez-la" : `${pending.length} mesures à faire : saisissez-les`} quand elle{pending.length > 1 ? "s sont prises" : " est prise"} (ex. 24 h après le début de la fabrication).
            </p>
          )}
          <ul className="list">
            {checks.map((c) => (
              <li key={c.id} className="block">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <span>
                    <b>{c.name}</b>
                    <div className="meta">{fr(c.created_at)}{c.author ? ` · ${c.author}` : ""}{lim(c) ? ` · ${lim(c)}` : ""}</div>
                  </span>
                  <span className={c.conform ? "pill" : "pill bad"}>{num(c.value)} {c.unit}</span>
                </div>
                {!c.conform && c.action && <div className="meta">Action : {c.action}</div>}
                {c.corrections && (
                  <div className="meta" style={{ whiteSpace: "pre-line", marginTop: 4 }}>
                    Valeur{c.corrections.includes("\n") ? "s" : ""} précédente{c.corrections.includes("\n") ? "s" : ""} : {c.corrections}
                  </div>
                )}
                {!lot.cancelled_at && (
                  <details style={{ marginTop: 6 }}>
                    <summary style={{ fontSize: 14 }}>Corriger la valeur</summary>
                    <form action={correctCriticalPoint}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="back" value={here} />
                      <label htmlFor={`cc-${c.id}-v`}>Nouvelle valeur{c.unit ? ` (${c.unit})` : ""}</label>
                      <TempInput id={`cc-${c.id}-v`} name="value" required />
                      <label htmlFor={`cc-${c.id}-r`}>Motif de la correction</label>
                      <input id={`cc-${c.id}-r`} name="reason" required placeholder="ex. erreur de saisie, mesure refaite" />
                      <label htmlFor={`cc-${c.id}-x`}>Si hors limites : action corrective</label>
                      <input id={`cc-${c.id}-x`} name="action" placeholder="ex. lot déclassé" />
                      <Author id={`cc-${c.id}-a`} />
                      <button className="btn" type="submit">Corriger</button>
                    </form>
                  </details>
                )}
              </li>
            ))}
            {pending.map((p) => {
              const k = `pc-${p.check_id}`;
              return (
                <li key={k} className="block">
                  <form action={recordCriticalPoint}>
                    <input type="hidden" name="batch_id" value={lot.id} />
                    <input type="hidden" name="check_id" value={p.check_id} />
                    <input type="hidden" name="back" value={here} />
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <span><b>{p.name}</b>{lim(p) && <div className="meta">{lim(p)}</div>}</span>
                      <span className="pill todo">À mesurer</span>
                    </div>
                    <label htmlFor={`${k}-v`}>Valeur mesurée{p.unit ? ` (${p.unit})` : ""}</label>
                    <TempInput id={`${k}-v`} name="value" required />
                    <label htmlFor={`${k}-x`}>Si hors limites : action corrective</label>
                    <input id={`${k}-x`} name="action" placeholder={p.action || "ex. recommencer, lot déclassé"} />
                    <Author id={`${k}-a`} />
                    <button className="btn" type="submit">Enregistrer la mesure</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!lot.cancelled_at && !lot.blocked && !soldOut && (
        <section className="card">
          <h2>Vendu au marché</h2>
          <p className="meta" style={{ marginTop: -4 }}>Vente directe (marché, boutique, à la ferme) : pas de client à indiquer.</p>
          <form action={addMove}>
            <input type="hidden" name="batch_id" value={lot.id} />
            <input type="hidden" name="kind" value="boutique" />
            <input type="hidden" name="back" value={here} />
            <label htmlFor="mk-qty">Quantité vendue{bilan ? ` (${bilan.theoretical} en stock)` : ""}</label>
            <input id="mk-qty" name="quantity" inputMode="numeric" required defaultValue={bilan && bilan.theoretical > 0 ? String(bilan.theoretical) : ""} />
            <label htmlFor="mk-note">Marché (facultatif)</label>
            <input id="mk-note" name="note" placeholder="ex. marché de Saint-Jean-de-Luz" />
            <Author id="mk-author" />
            <button className="btn" type="submit">Enregistrer la vente</button>
          </form>
        </section>
      )}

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
