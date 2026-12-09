import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, num, today, weekStart } from "@/lib/dates";
import { Flash, type Msg } from "@/components/ui";
import SaleForm from "@/components/SaleForm";

type Sale = { id: number; code: string; batch_id: number; product: string; client: string; sold_on: string; quantity: string; cancelled_at: string | null };
type Client = { id: number; name: string; address: string; distance_km: number | null; n: number };

export default async function Ventes({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const [batches, clients, sales, user] = await Promise.all([
    all<{ id: number; code: string; name: string }>(
      `SELECT b.id, b.code, r.name FROM batches b JOIN recipes r ON r.id = b.recipe_id
       WHERE b.user_id = ? AND b.cancelled_at IS NULL AND b.dlc >= ? ORDER BY b.id DESC LIMIT 60`,
      [s.uid, today()],
    ),
    all<Client>(
      `SELECT c.id, c.name, c.address, c.distance_km, (SELECT COUNT(*) FROM sales sa WHERE sa.client_id = c.id AND sa.cancelled_at IS NULL) AS n
       FROM clients c WHERE c.user_id = ? ORDER BY c.name`,
      [s.uid],
    ),
    all<Sale>(
      `SELECT sa.id, b.code, b.id AS batch_id, r.name AS product, c.name AS client, sa.sold_on, sa.quantity, sa.cancelled_at
       FROM sales sa JOIN batches b ON b.id = sa.batch_id JOIN recipes r ON r.id = b.recipe_id JOIN clients c ON c.id = sa.client_id
       WHERE sa.user_id = ? ORDER BY sa.sold_on DESC, sa.id DESC LIMIT 60`,
      [s.uid],
    ),
    one<{ statut: string }>("SELECT statut FROM users WHERE id = ?", [s.uid]),
  ]);
  const ws = weekStart(today());
  const weekCount = sales.filter((x) => !x.cancelled_at && x.sold_on >= ws).length;

  return (
    <>
      <h1>Ventes et livraisons</h1>
      <p className="sub">Chaque vente relie un lot à un client : c&apos;est votre traçabilité aval.</p>
      <Flash {...m} />

      {user?.statut === "derogation" && (
        <section className="card warn">
          <b>Dérogation à l&apos;agrément</b>
          <div>Livraisons à d&apos;autres commerces : 80 km maximum à vol d&apos;oiseau, et quantités hebdomadaires plafonnées. {weekCount} vente{weekCount > 1 ? "s" : ""} cette semaine.</div>
        </section>
      )}

      <section className="card">
        <h2>Nouvelle vente</h2>
        {batches.length === 0 ? (
          <p className="meta">Aucun lot en cours de vie. <Link href="/fabrication">Noter une fabrication</Link></p>
        ) : (
          <SaleForm
            batches={batches.map((b) => ({ id: b.id, label: `${b.code} – ${b.name}` }))}
            clients={clients.map((c) => ({ id: c.id, label: c.name }))}
            back="/ventes"
          />
        )}
      </section>

      <section className="card">
        <h2>Dernières ventes</h2>
        {sales.length === 0 ? (
          <p className="meta">Aucune vente enregistrée.</p>
        ) : (
          <ul className="list">
            {sales.map((x) => (
              <li key={x.id}>
                <Link href={`/lots/${x.batch_id}`} className={`rowlink ${x.cancelled_at ? "cancelled" : ""}`}>
                  <b>{x.client}</b>
                  <div className="meta">{x.code} · {x.product}{x.quantity ? ` · ${x.quantity}` : ""}</div>
                </Link>
                <span className="meta">{fr(x.sold_on)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {clients.length > 0 && (
        <section className="card">
          <h2>Clients</h2>
          <ul className="list">
            {clients.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.name}</b>
                  <div className="meta">{c.address}{c.distance_km !== null ? ` · ${num(c.distance_km)} km` : ""}</div>
                </span>
                <span className={c.distance_km !== null && Number(c.distance_km) > 80 ? "pill bad" : "pill grey"}>{Number(c.n)} vente{Number(c.n) > 1 ? "s" : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
