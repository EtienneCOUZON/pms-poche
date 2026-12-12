import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { Back, Flash, type Msg } from "@/components/ui";

type R = { id: number; name: string; code: string; dlc_days: number; dlc_type: string; checks: number };

/** Fiches produits : la liste, et le bouton pour en créer une */
export default async function Recettes({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<R>(
    `SELECT r.id, r.name, r.code, r.dlc_days, r.dlc_type, (SELECT COUNT(*) FROM recipe_checks c WHERE c.recipe_id = r.id) AS checks
     FROM recipes r WHERE r.user_id = ? AND r.archived = 0 ORDER BY r.name`,
    [s.uid],
  );
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Fiches produits</h1>
      <p className="sub">Une fiche par produit : fabrications, points à surveiller et étiquettes.</p>
      <Flash {...m} />

      {rows.length > 0 && (
        <section className="card">
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/recettes/${r.id}`} className="rowlink">
                  <b>{r.name}</b>
                  <div className="meta">
                    {r.dlc_type} {r.dlc_days} j · {Number(r.checks)} point{Number(r.checks) > 1 ? "s" : ""} à surveiller
                  </div>
                </Link>
                <span className="pill grey">{r.code}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Link href="/recettes/nouvelle" className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </span>
        <span className="tx"><b>Nouvelle fiche produit</b></span>
      </Link>
    </>
  );
}
