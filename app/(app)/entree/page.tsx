import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { DECISIONS, ENTRY_KINDS } from "@/lib/ref";
import { addReception } from "@/app/actions/saisies";
import { Author, Back, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";
import TempInput from "@/components/TempInput";

type R = { id: number; product: string; lot: string; quantity: string; temp: number | null; decision: string; kind: string; author: string; created_at: string; supplier: string; cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string };

/** Entrée : ce qui arrive dans l'atelier (lait de la ferme, ingrédient, emballage). Le lot reçu est proposé à la fabrication. */
export default async function Entree({ searchParams }: { searchParams: Promise<{ type?: string } & Awaited<Msg>> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const kind = sp.type && sp.type in ENTRY_KINDS ? sp.type : "lait_ferme";
  const suppliers = await all<{ id: number; name: string; statut: string; kind: string }>("SELECT id, name, statut, kind FROM suppliers WHERE user_id = ? AND kind != 'interne' ORDER BY name", [s.uid]);
  const rows = await all<R>(
    `SELECT r.id, r.product, r.lot, r.quantity, r.temp, r.decision, r.kind, r.author, r.created_at, su.name AS supplier, r.cancelled_at, r.cancel_reason, r.cancelled_by
     FROM receptions r JOIN suppliers su ON su.id = r.supplier_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 15`,
    [s.uid],
  );
  const own = kind === "lait_ferme";
  return (
    <>
      <Back href="/lots" label="Mes lots" />
      <h1>Entrée</h1>
      <p className="sub">Ce qui arrive dans l&apos;atelier. Le lot reçu sera proposé à la fabrication.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <div className="seglist" role="tablist" aria-label="Type d'entrée">
        {Object.entries(ENTRY_KINDS).map(([k, v]) => (
          <Link key={k} href={`/entree?type=${k}`} className={k === kind ? "on" : ""} aria-current={k === kind ? "page" : undefined}>{v}</Link>
        ))}
      </div>

      <form action={addReception} className="card">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="back" value={`/entree?type=${kind}`} />
        {!own && (
          <>
            <label htmlFor="sup">Fournisseur</label>
            <select id="sup" name="supplier_id" defaultValue="">
              <option value="">{suppliers.length ? "Choisir…" : "Aucun fournisseur : ajoutez-le ci-dessous"}</option>
              {suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}{x.statut ? ` · ${x.statut}` : ""}</option>)}
            </select>
            <details style={{ marginTop: 8 }} open={suppliers.length === 0}>
              <summary style={{ fontSize: 14 }}>Nouveau fournisseur</summary>
              <div className="row">
                <div><label htmlFor="ns">Nom</label><input id="ns" name="new_supplier" placeholder="ex. Fromagerie Services" /></div>
                <div><label htmlFor="nst">Statut sanitaire</label><input id="nst" name="new_statut" placeholder="agréé ou déclaré" /></div>
              </div>
            </details>
          </>
        )}
        <label htmlFor="product">{own ? "Produit" : kind === "emballage" ? "Emballage" : "Ingrédient"}</label>
        <input id="product" name="product" defaultValue={own ? "Lait cru" : ""} placeholder={kind === "emballage" ? "ex. Pots 500 g" : "ex. Ferments lactiques"} required />
        <div className="row">
          <div><label htmlFor="lot">{own ? "Traite du" : "Lot du fournisseur"}</label><input id="lot" name="lot" placeholder={own ? "ex. 11 déc. matin" : "ex. F-882"} /></div>
          {!own && <div><label htmlFor="dlc">DLC ou DDM</label><input id="dlc" name="dlc" type="date" /></div>}
        </div>
        <div className="row">
          <div><label htmlFor="quantity">Quantité</label><input id="quantity" name="quantity" placeholder={own ? "ex. 210 L" : "ex. 5 kg"} /></div>
          {kind !== "emballage" && <div><label htmlFor="temp">Température (°C)</label><TempInput id="temp" name="temp" /></div>}
        </div>
        <label>Contrôle à réception</label>
        <p className="hint" style={{ marginTop: 0 }}>Emballage, étiquette, propreté du camion</p>
        <div className="seg">
          <label><input type="radio" name="visual" value="oui" defaultChecked /> Conforme</label>
          <label className="no"><input type="radio" name="visual" value="non" /> Non conforme</label>
        </div>
        <label>Décision</label>
        <div className="seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          {Object.entries(DECISIONS).map(([k, v]) => (
            <label key={k} className={k === "refuse" ? "no" : ""}><input type="radio" name="decision" value={k} defaultChecked={k === "accepte"} /> {v}</label>
          ))}
        </div>
        <label htmlFor="action">Si non conforme ou refusée : ce qui ne va pas et ce que vous faites</label>
        <input id="action" name="action" placeholder="ex. livraison sans numéro de lot, refusée" />
        <p className="hint">Non conforme ou refusée : une non-conformité s&apos;ouvre.</p>
        <label htmlFor="bl_ref">N° du bon de livraison</label>
        <input id="bl_ref" name="bl_ref" placeholder="facultatif" />
        <Author />
        <button className="btn" type="submit">Enregistrer l&apos;entrée</button>
      </form>

      <section className="card">
        <h2>Dernières entrées</h2>
        {rows.length === 0 ? <p className="meta">Aucune entrée pour l&apos;instant.</p> : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id} className="block">
                <div className={r.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{r.product}</b>
                    <div className="meta">{r.supplier} · {fr(r.created_at)}{r.lot ? ` · ${r.kind === "lait_ferme" ? "traite" : "lot"} ${r.lot}` : ""}{r.quantity ? ` · ${r.quantity}` : ""}{r.temp !== null ? ` · ${num(r.temp)} °C` : ""}{r.author ? ` · ${r.author}` : ""}</div>
                  </span>
                  <span className={r.decision === "accepte" ? "pill" : r.decision === "refuse" ? "pill bad" : "pill todo"}>{DECISIONS[r.decision]}</span>
                </div>
                <CancelledNote at={r.cancelled_at} reason={r.cancel_reason} by={r.cancelled_by} />
                {!r.cancelled_at && <CancelForm table="receptions" id={r.id} back="/entree" />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
