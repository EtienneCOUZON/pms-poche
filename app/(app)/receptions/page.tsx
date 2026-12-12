import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { DECISIONS } from "@/lib/ref";
import { addReception } from "@/app/actions/saisies";
import { Author, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";
import TempInput from "@/components/TempInput";

type R = {
  id: number; product: string; lot: string; dlc: string; quantity: string; temp: number | null; visual_ok: number; decision: string;
  bl_ref: string; author: string; created_at: string; cancelled_at: string | null; cancel_reason: string | null; supplier: string;
};

export default async function Receptions({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const suppliers = await all<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE user_id = ? ORDER BY name", [s.uid]);
  const rows = await all<R>(
    `SELECT r.*, su.name AS supplier FROM receptions r JOIN suppliers su ON su.id = r.supplier_id
     WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 60`,
    [s.uid],
  );

  return (
    <>
      <h1>Réceptions</h1>
      <p className="sub">Matières premières, ingrédients et emballages reçus. Le lot servira à la traçabilité de vos fabrications.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Nouvelle réception</h2>
        <form action={addReception}>
          <label htmlFor="sup">Fournisseur</label>
          <select id="sup" name="supplier_id" defaultValue="">
            <option value="">{suppliers.length ? "Choisir…" : "Aucun fournisseur : ajoutez-le ci-dessous"}</option>
            {suppliers.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
          <details style={{ marginTop: 8 }} open={suppliers.length === 0}>
            <summary style={{ fontSize: 14 }}>Nouveau fournisseur</summary>
            <div className="row">
              <div>
                <label htmlFor="ns">Nom</label>
                <input id="ns" name="new_supplier" placeholder="ex. Fromagerie Dupont" />
              </div>
              <div>
                <label htmlFor="nst">Statut sanitaire</label>
                <input id="nst" name="new_statut" placeholder="ex. agréé FR 12.345.001 CE" />
              </div>
            </div>
          </details>
          <label htmlFor="product">Produit</label>
          <input id="product" name="product" placeholder="ex. Présure liquide, pots en verre 250 g" required />
          <div className="row">
            <div>
              <label htmlFor="lot">N° de lot</label>
              <input id="lot" name="lot" placeholder="ex. P-2207" />
            </div>
            <div>
              <label htmlFor="dlc">DLC / DDM</label>
              <input id="dlc" name="dlc" placeholder="ex. 30/01/2027" />
            </div>
          </div>
          <div className="row">
            <div>
              <label htmlFor="qty">Quantité</label>
              <input id="qty" name="quantity" placeholder="ex. 2 L, 20 kg" />
            </div>
            <div>
              <label htmlFor="temp">T° à réception (°C)</label>
              <TempInput id="temp" name="temp" placeholder="si produit froid" />
            </div>
          </div>
          <label>Contrôle visuel (emballage, propreté, dates)</label>
          <div className="seg">
            <label><input type="radio" name="visual" value="oui" defaultChecked /> Conforme</label>
            <label className="no"><input type="radio" name="visual" value="non" /> Non conforme</label>
          </div>
          <details style={{ marginTop: 10 }}>
            <summary style={{ fontSize: 14 }}>En cas de problème</summary>
            <label htmlFor="decision">Décision</label>
            <select id="decision" name="decision" defaultValue="accepte">
              {Object.entries(DECISIONS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <label htmlFor="action">Ce qui ne va pas et ce que vous faites</label>
            <input id="action" name="action" placeholder="ex. carton abîmé, produit refusé et renvoyé" />
          </details>
          <div className="row">
            <div>
              <label htmlFor="bl">N° du bon de livraison</label>
              <input id="bl" name="bl_ref" placeholder="facultatif" />
            </div>
            <div>
              <Author />
            </div>
          </div>
          <button className="btn" type="submit">Enregistrer la réception</button>
        </form>
      </section>

      <section className="card">
        <h2>Historique</h2>
        {rows.length === 0 ? (
          <p className="meta">Aucune réception enregistrée.</p>
        ) : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id} className="block">
                <div className={r.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{r.product}</b>
                    <div className="meta">
                      {r.supplier}{r.lot ? ` · lot ${r.lot}` : ""}{r.dlc ? ` · DLC ${r.dlc}` : ""}{r.quantity ? ` · ${r.quantity}` : ""}
                      {r.temp !== null ? ` · ${num(r.temp)} °C` : ""}
                    </div>
                    <div className="meta">{fr(r.created_at)}{r.author ? ` · ${r.author}` : ""}{r.bl_ref ? ` · BL ${r.bl_ref}` : ""}</div>
                  </span>
                  <span className={r.decision === "accepte" && r.visual_ok ? "pill" : "pill bad"}>{DECISIONS[r.decision] ?? r.decision}</span>
                </div>
                <CancelledNote at={r.cancelled_at} reason={r.cancel_reason} />
                {!r.cancelled_at && <CancelForm table="receptions" id={r.id} back="/receptions" />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
