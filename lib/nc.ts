import { run } from "@/lib/db";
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
}) {
  await run(
    `INSERT INTO nonconformities (user_id, source, description, batch_codes, action, author, created_at, category, level, products_where, danger, prevention)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      o.uid, o.source, o.description, o.batchCodes ?? "", o.action ?? "", o.author ?? "", nowStamp(),
      o.category ?? "", o.level ?? 1, o.where ?? "", o.danger ?? "", o.prevention ?? "",
    ],
  );
}
