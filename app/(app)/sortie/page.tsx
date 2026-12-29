import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, today } from "@/lib/dates";
import { DEROGATION_CEILING, DEROGATION_KM, MOVE_KINDS } from "@/lib/ref";
import { lotsWithStock } from "@/lib/stock";
import { getProfile } from "@/lib/profile";
import { addSale } from "@/app/actions/saisies";
import { addMove } from "@/app/actions/plan";
import { Author, Back, Flash, type Msg } from "@/components/ui";
import TempInput from "@/components/TempInput";

const TYPES: Record<string, string> = { boutique: "Marché / vente directe", pro: "Vente pro", perte: "Perte", don: "Don", salarie: "Salariés", analyse: "Analyse" };

/** Sortie : tout ce qui quitte le stock, avec son lot. Le plus ancien lot est proposé en premier. */
export default async function Sortie({ searchParams }: { searchParams: Promise<{ type?: string } & Awaited<Msg>> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const type = sp.type && sp.type in TYPES ? sp.type : "boutique";
  const [lots, clients, profile] = await Promise.all([
    lotsWithStock(s.uid),
    all<{ id: number; name: string; distance_km: number | null }>("SELECT id, name, distance_km FROM clients WHERE user_id = ? ORDER BY name", [s.uid]),
    getProfile(s.uid),
  ]);
  const avail = lots.filter((l) => !l.blocked && !l.sold_out && (l.stock === null || l.stock > 0));
  const here = `/sortie?type=${type}`;

  // Dérogation à l'agrément : part de la production livrée aux pros ce mois (plafond 30 %)
  let share: number | null = null;
  if (profile.statut === "derogation") {
    const month = today().slice(0, 8);
    const r = await one<{ pro: number | null; made: number | null }>(
      `SELECT (SELECT SUM(qty_num) FROM sales WHERE user_id = ? AND cancelled_at IS NULL AND sold_on LIKE ?) AS pro,
              (SELECT SUM(qty_made) FROM batches WHERE user_id = ? AND cancelled_at IS NULL AND made_on LIKE ?) AS made`,
      [s.uid, `${month}%`, s.uid, `${month}%`],
    );
    if (r?.made) share = Math.round((Number(r.pro ?? 0) / Number(r.made)) * 100);
  }

  const kind = type === "boutique" ? "boutique" : type === "perte" ? "perte" : type === "don" ? "don" : type === "salarie" ? "salarie" : "analyse";
  return (
    <>
      <Back href="/lots" label="Mes lots" />
      <h1>Sortie</h1>
      <p className="sub">Tout ce qui quitte le stock, avec son lot.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <div className="seglist" role="tablist" aria-label="Type de sortie">
        {Object.entries(TYPES).map(([k, v]) => <Link key={k} href={`/sortie?type=${k}`} className={k === type ? "on" : ""}>{v}</Link>)}
      </div>

      {avail.length === 0 ? (
        <section className="card">
          <p className="meta">Aucun lot disponible : créez une fabrication d&apos;abord (un lot bloqué ou épuisé n&apos;est pas proposé).</p>
          <Link href="/fabrication" className="btn">Nouvelle fabrication</Link>
        </section>
      ) : type === "pro" ? (
        <form action={addSale} className="card">
          <input type="hidden" name="back" value={here} />
          <input type="hidden" name="to_bl" value="1" />
          <label htmlFor="client">Client</label>
          <select id="client" name="client_id" defaultValue="">
            <option value="">{clients.length ? "Choisir…" : "Aucun client : ajoutez-le ci-dessous"}</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.distance_km !== null ? ` · ${c.distance_km} km` : ""}</option>)}
          </select>
          <details style={{ marginTop: 8 }} open={clients.length === 0}>
            <summary style={{ fontSize: 14 }}>Nouveau client</summary>
            <label htmlFor="nc-name">Nom</label>
            <input id="nc-name" name="new_client" placeholder="ex. Biocoop Vienne" />
            <div className="row">
              <div><label htmlFor="nc-addr">Adresse</label><input id="nc-addr" name="new_address" placeholder="facultatif" /></div>
              <div><label htmlFor="nc-km">Distance (km)</label><input id="nc-km" name="new_distance" inputMode="decimal" /></div>
            </div>
            {profile.statut === "derogation" && <p className="hint">Dans la limite des {DEROGATION_KM} km de la dérogation.</p>}
          </details>
          <label htmlFor="batch">Lot et quantité</label>
          <p className="hint" style={{ marginTop: 0 }}>Le plus ancien lot est proposé en premier</p>
          <select id="batch" name="batch_id" required defaultValue={avail[0].id}>
            {avail.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name}{l.stock !== null ? ` · ${l.stock} en stock` : ""} · DLC {fr(l.dlc)}</option>)}
          </select>
          <div className="row3">
            <div><label htmlFor="quantity">Quantité</label><input id="quantity" name="quantity" inputMode="numeric" placeholder="ex. 120" required /></div>
            <div><label htmlFor="temp">T° départ</label><TempInput id="temp" name="temp" placeholder="°C" /></div>
            <div><label htmlFor="sold_on">Date</label><input id="sold_on" name="sold_on" type="date" defaultValue={today()} /></div>
          </div>
          {share !== null && (
            <div style={{ marginTop: 14 }}>
              <div className="meta">Vendu aux pros ce mois : <b>{share} % de la production</b></div>
              <div className={share >= DEROGATION_CEILING - 5 ? "bar warn" : "bar"}><i style={{ width: `${Math.min(100, share)}%` }} /></div>
              <p className="hint">Plafond de la dérogation : {DEROGATION_CEILING} %.{share >= DEROGATION_CEILING - 5 ? " Vous en êtes proche." : ""}</p>
            </div>
          )}
          <Author />
          <button className="btn" type="submit">Enregistrer et imprimer le bon de livraison</button>
        </form>
      ) : (
        <form action={addMove} className="card">
          <input type="hidden" name="back" value={here} />
          <input type="hidden" name="kind" value={kind} />
          <h2>{MOVE_KINDS[kind].label}</h2>
          <label htmlFor="batch">Lot</label>
          <select id="batch" name="batch_id" required defaultValue={avail[0].id}>
            {avail.map((l) => <option key={l.id} value={l.id}>{l.code} · {l.name}{l.stock !== null ? ` · ${l.stock} en stock` : ""} · DLC {fr(l.dlc)}</option>)}
          </select>
          <label htmlFor="quantity">Quantité</label>
          <input id="quantity" name="quantity" inputMode="numeric" required />
          <label htmlFor="note">Précision (facultatif)</label>
          <input id="note" name="note" placeholder={kind === "analyse" ? "ex. envoyé au laboratoire" : kind === "don" ? "ex. banque alimentaire" : kind === "boutique" ? "ex. marché de Saint-Jean-de-Luz" : ""} />
          <Author />
          <button className="btn" type="submit">Enregistrer la sortie</button>
        </form>
      )}
    </>
  );
}
