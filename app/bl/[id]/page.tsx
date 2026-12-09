import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { STATUTS, ovalMark } from "@/lib/ref";
import PrintButton from "@/components/PrintButton";

type S = {
  id: number; sold_on: string; quantity: string; temp: number | null; code: string; batch_id: number; dlc: string; dlc_type: string; product: string;
  client: string; client_address: string;
};
type U = { farm_name: string; address: string; statut: string; agrement: string; email: string };

// Bon de livraison : informations de traçabilité exigées par le règlement (UE) 931/2011
export default async function BonLivraison({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireUser();
  const { id } = await params;
  const sale = await one<S>(
    `SELECT sa.id, sa.sold_on, sa.quantity, sa.temp, b.code, b.id AS batch_id, b.dlc, r.dlc_type, r.name AS product,
       c.name AS client, c.address AS client_address
     FROM sales sa JOIN batches b ON b.id = sa.batch_id JOIN recipes r ON r.id = b.recipe_id JOIN clients c ON c.id = sa.client_id
     WHERE sa.id = ? AND sa.user_id = ? AND sa.cancelled_at IS NULL`,
    [Number(id), s.uid],
  );
  if (!sale) notFound();
  const u = (await one<U>("SELECT farm_name, address, statut, agrement, email FROM users WHERE id = ?", [s.uid]))!;

  return (
    <main className="legal" style={{ background: "#fff", minHeight: "100vh" }}>
      <div className="no-print" style={{ marginBottom: 12 }}>
        <Link href={`/lots/${sale.batch_id}`} className="back-link">← Retour au lot</Link>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
        <div>
          <b style={{ fontSize: 18 }}>{u.farm_name}</b>
          <div style={{ whiteSpace: "pre-line" }}>{u.address}</div>
          <div className="meta">{STATUTS[u.statut]}{u.statut === "agree" && u.agrement ? ` · ${ovalMark(u.agrement)}` : ""}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Bon de livraison</h1>
          <div>N° BL-{String(sale.id).padStart(5, "0")}</div>
          <div>Date d&apos;expédition : {fr(sale.sold_on)}</div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 22 }}>
        <span className="meta">Destinataire</span>
        <div><b>{sale.client}</b></div>
        <div style={{ whiteSpace: "pre-line" }}>{sale.client_address}</div>
      </div>

      <table>
        <thead>
          <tr><th>Produit</th><th>N° de lot</th><th>{sale.dlc_type}</th><th>Quantité</th></tr>
        </thead>
        <tbody>
          <tr><td>{sale.product}</td><td><b>{sale.code}</b></td><td>{fr(sale.dlc)}</td><td>{sale.quantity}</td></tr>
        </tbody>
      </table>
      {sale.temp !== null && <p>Température au chargement : {num(sale.temp)} °C</p>}

      <div className="row" style={{ marginTop: 40 }}>
        <div>Signature expéditeur :</div>
        <div>Signature et cachet du destinataire :</div>
      </div>
      <p className="meta" style={{ marginTop: 50 }}>Document à conserver pour la traçabilité des denrées alimentaires.</p>
      <PrintButton label="Imprimer le bon de livraison" />
    </main>
  );
}
