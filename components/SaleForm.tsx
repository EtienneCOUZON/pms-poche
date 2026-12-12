import { addSale } from "@/app/actions/saisies";
import { today } from "@/lib/dates";
import { Author } from "@/components/ui";
import TempInput from "@/components/TempInput";

type Opt = { id: number; label: string };

/** Formulaire de vente : depuis la page Ventes (choix du lot) ou depuis la fiche d'un lot (lot imposé) */
export default function SaleForm({ batches, batchId, clients, back }: { batches?: Opt[]; batchId?: number; clients: Opt[]; back: string }) {
  return (
    <form action={addSale}>
      <input type="hidden" name="back" value={back} />
      {batchId ? (
        <input type="hidden" name="batch_id" value={batchId} />
      ) : (
        <>
          <label htmlFor="batch">Lot vendu</label>
          <select id="batch" name="batch_id" required defaultValue="">
            <option value="" disabled>Choisir…</option>
            {(batches ?? []).map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </>
      )}
      <label htmlFor="client">Client</label>
      <select id="client" name="client_id" defaultValue="">
        <option value="">{clients.length ? "Choisir…" : "Aucun client : ajoutez-le ci-dessous"}</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>{c.label}</option>
        ))}
      </select>
      <details style={{ marginTop: 8 }} open={clients.length === 0}>
        <summary style={{ fontSize: 14 }}>Nouveau client</summary>
        <label htmlFor="nc-name">Nom</label>
        <input id="nc-name" name="new_client" placeholder="ex. Biocoop Figeac, marché de Cahors" />
        <div className="row">
          <div>
            <label htmlFor="nc-addr">Adresse</label>
            <input id="nc-addr" name="new_address" placeholder="facultatif" />
          </div>
          <div>
            <label htmlFor="nc-km">Distance (km)</label>
            <input id="nc-km" name="new_distance" inputMode="decimal" placeholder="à vol d'oiseau" />
          </div>
        </div>
      </details>
      <div className="row3">
        <div>
          <label htmlFor="sold_on">Date</label>
          <input id="sold_on" name="sold_on" type="date" defaultValue={today()} />
        </div>
        <div>
          <label htmlFor="s-qty">Quantité</label>
          <input id="s-qty" name="quantity" placeholder="ex. 6 pots" />
        </div>
        <div>
          <label htmlFor="s-temp">T° transport</label>
          <TempInput id="s-temp" name="temp" placeholder="°C" />
        </div>
      </div>
      <Author id="s-author" />
      <button className="btn" type="submit">Enregistrer la vente</button>
    </form>
  );
}
