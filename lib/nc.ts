import { all, run } from "@/lib/db";
import { nowStamp } from "@/lib/dates";

/** Niveau d'une non-conformité (aide à la décision « Faut-il prévenir la DDPP ? », instruction DGAL 2023-14)
 *  1 = écart rattrapé, pas de déclaration · 2 = à signaler (délai 4 jours ouvrés, ou sauf si le PMS a fonctionné) · 3 = alerte (jour ouvré suivant) */
export function ncLevel(where: string, danger: string): 1 | 2 | 3 {
  const sold = where === "vendus";
  if (danger === "oui") return sold ? 3 : 2;
  if (sold) return 2; // non dangereux ou doute, mais déjà chez les clients
  return 1;
}

export const LEVEL_TEXT: Record<number, string> = {
  1: "Écart rattrapé. Pas de déclaration à la DDPP. Gardez la fiche dans le registre.",
  2: "À signaler à la DDPP, sauf si les mesures de votre PMS sont appliquées et efficaces (4 jours ouvrés au plus si le produit est déjà vendu).",
  3: "Alerte : signalement à la DDPP le jour ouvré suivant, et retrait-rappel du lot.",
};

/** Ouvre une non-conformité (appelé automatiquement par les saisies hors limites). */
export async function openNC(o: {
  uid: number;
  source: string;
  description: string;
  batchCodes?: string;
  action?: string;
  author?: string;
  category?: string;
  level?: number;
  where?: string;
  danger?: string;
  prevention?: string;
  batchIds?: number[];
}) {
  const res = await run(
    `INSERT INTO nonconformities (user_id, source, description, batch_codes, action, author, created_at, category, level, products_where, danger, prevention)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      o.uid, o.source, o.description, o.batchCodes ?? "", o.action ?? "", o.author ?? "", nowStamp(),
      o.category ?? "", o.level ?? 1, o.where ?? "", o.danger ?? "", o.prevention ?? "",
    ],
  );
  const id = Number(res.lastInsertRowid);
  // Lots liés : par numéros (NC automatiques, ex. fabrication) ou par identifiants (formulaire)
  const codes = (o.batchCodes ?? "").split(/[,\s]+/).filter(Boolean);
  const ids = [...(o.batchIds ?? [])];
  for (const code of codes) {
    const b = await all<{ id: number }>("SELECT id FROM batches WHERE user_id = ? AND code = ?", [o.uid, code]);
    if (b[0]) ids.push(Number(b[0].id));
  }
  await setNcBatches(o.uid, id, ids);
  return id;
}

/** Remplace les lots liés à une non-conformité (uniquement des lots de l'atelier) et tient à jour le texte « batch_codes » affiché partout */
export async function setNcBatches(uid: number, ncId: number, batchIds: number[]) {
  const wanted = [...new Set(batchIds.filter((n) => Number.isInteger(n) && n > 0))];
  const rows = wanted.length
    ? await all<{ id: number; code: string }>(
        `SELECT id, code FROM batches WHERE user_id = ? AND id IN (${wanted.map(() => "?").join(",")}) ORDER BY made_on, id`,
        [uid, ...wanted],
      )
    : [];
  await run("DELETE FROM nonconformity_batches WHERE nc_id = ? AND user_id = ?", [ncId, uid]);
  for (const r of rows) await run("INSERT OR IGNORE INTO nonconformity_batches (nc_id, batch_id, user_id) VALUES (?, ?, ?)", [ncId, r.id, uid]);
  await run("UPDATE nonconformities SET batch_codes = ? WHERE id = ? AND user_id = ?", [rows.map((r) => r.code).join(", "), ncId, uid]);
}
