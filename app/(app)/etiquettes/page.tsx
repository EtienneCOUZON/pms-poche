import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";

type Lot = { id: number; code: string; name: string; dlc: string; dlc_type: string };

export default async function Etiquettes() {
  const s = await requireUser();
  const lots = await all<Lot>(
    `SELECT b.id, b.code, r.name, b.dlc, r.dlc_type FROM batches b JOIN recipes r ON r.id = b.recipe_id
     WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.id DESC LIMIT 50`,
    [s.uid],
  );
  return (
    <>
      <h1>Étiquettes</h1>
      <p className="sub">Planche A4 de 24 étiquettes (70 × 37 mm) avec les mentions obligatoires, reprises de la recette et de la fiche atelier.</p>
      <section className="card">
        {lots.length === 0 ? (
          <p className="meta">Notez d&apos;abord une fabrication : l&apos;étiquette reprend la recette et le lot.</p>
        ) : (
          <ul className="list">
            {lots.map((l) => (
              <li key={l.id}>
                <span>
                  <span className="code">{l.code}</span>
                  <div className="meta">{l.name} · {l.dlc_type} {fr(l.dlc)}</div>
                </span>
                <Link href={`/etiquette/${l.id}`} className="btn small">Imprimer</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
