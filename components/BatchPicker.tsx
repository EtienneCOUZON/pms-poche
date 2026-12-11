import Link from "next/link";
import { all } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fr } from "@/lib/dates";

/** Choix des lots concernés : uniquement des lots déjà enregistrés (lien non-conformité ↔ lot) */
export default async function BatchPicker({ selected = [] }: { selected?: number[] }) {
  const s = await getSession();
  const lots = s
    ? await all<{ id: number; code: string; name: string; made_on: string }>(
        `SELECT b.id, b.code, r.name, b.made_on FROM batches b JOIN recipes r ON r.id = b.recipe_id
         WHERE b.user_id = ? AND (b.cancelled_at IS NULL OR b.id IN (${selected.length ? selected.map(() => "?").join(",") : "-1"}))
         ORDER BY b.made_on DESC, b.id DESC LIMIT 60`,
        [s.uid, ...selected],
      )
    : [];
  if (lots.length === 0) {
    return (
      <p className="hint" style={{ marginTop: 0 }}>
        Aucun lot enregistré pour l&apos;instant. Un lot se crée dans <Link href="/fabrication">Fabrication</Link> : vous pourrez ensuite le relier ici.
      </p>
    );
  }
  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>Cochez les lots déjà fabriqués qui sont concernés (facultatif).</p>
      <div style={{ maxHeight: 220, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 12, padding: "2px 12px 10px" }}>
        {lots.map((l) => (
          <label key={l.id} className="check">
            <input type="checkbox" name="batch_ids" value={l.id} defaultChecked={selected.includes(l.id)} />
            <span>
              <b>{l.code}</b>
              <span className="meta"> · {l.name} · {fr(l.made_on)}</span>
            </span>
          </label>
        ))}
      </div>
    </>
  );
}
