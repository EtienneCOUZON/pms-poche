import { all } from "@/lib/db";
import { addDays, today } from "@/lib/dates";

/**
 * Enregistrements des points critiques.
 * Chaque point critique d'une recette (recipe_checks) se contrôle sur chaque lot ; la valeur est consignée dans batch_checks.
 * Un lot est « en cours » tant qu'un de ses points n'est pas enregistré (lots non annulés des 30 derniers jours,
 * points qui existaient déjà quand le lot a été créé).
 */
export type PendingPoint = { check_id: number; name: string; unit: string; min_val: number | null; max_val: number | null; action: string };
export type PendingLot = {
  batch_id: number; code: string; made_on: string; recipe_id: number; recipe: string;
  total: number; done: number; points: PendingPoint[];
};

export async function pendingPoints(uid: number, recipeId?: number): Promise<PendingLot[]> {
  const rows = await all<PendingPoint & { batch_id: number; code: string; made_on: string; recipe_id: number; recipe: string; recorded: number }>(
    `SELECT b.id AS batch_id, b.code, b.made_on, r.id AS recipe_id, r.name AS recipe,
       rc.id AS check_id, rc.name, rc.unit, rc.min_val, rc.max_val, rc.action,
       EXISTS (SELECT 1 FROM batch_checks bc WHERE bc.batch_id = b.id AND bc.user_id = b.user_id
               AND (bc.check_id = rc.id OR (bc.check_id IS NULL AND bc.name = rc.name))) AS recorded
     FROM batches b
     JOIN recipes r ON r.id = b.recipe_id
     JOIN recipe_checks rc ON rc.recipe_id = r.id AND rc.user_id = b.user_id
     WHERE b.user_id = ? AND b.cancelled_at IS NULL AND b.made_on >= ?
       AND (rc.created_at = '' OR rc.created_at <= b.created_at)
       AND (? = 0 OR r.id = ?)
     ORDER BY b.made_on DESC, b.id DESC, rc.id`,
    [uid, addDays(today(), -30), recipeId ?? 0, recipeId ?? 0],
  );
  const lots = new Map<number, PendingLot>();
  for (const x of rows) {
    const l = lots.get(x.batch_id) ?? { batch_id: x.batch_id, code: x.code, made_on: x.made_on, recipe_id: x.recipe_id, recipe: x.recipe, total: 0, done: 0, points: [] };
    l.total++;
    if (Number(x.recorded)) l.done++;
    else l.points.push({ check_id: x.check_id, name: x.name, unit: x.unit, min_val: x.min_val, max_val: x.max_val, action: x.action });
    lots.set(x.batch_id, l);
  }
  return [...lots.values()].filter((l) => l.points.length > 0);
}

/** Points critiques d'un lot encore à mesurer (ex. une valeur prise 24 h après le début de la fabrication) */
export async function lotPendingPoints(uid: number, batchId: number): Promise<PendingPoint[]> {
  return all<PendingPoint>(
    `SELECT rc.id AS check_id, rc.name, rc.unit, rc.min_val, rc.max_val, rc.action
     FROM batches b JOIN recipe_checks rc ON rc.recipe_id = b.recipe_id AND rc.user_id = b.user_id
     WHERE b.id = ? AND b.user_id = ? AND b.cancelled_at IS NULL
       AND (rc.created_at = '' OR rc.created_at <= b.created_at)
       AND NOT EXISTS (SELECT 1 FROM batch_checks bc WHERE bc.batch_id = b.id AND bc.user_id = b.user_id
                       AND (bc.check_id = rc.id OR (bc.check_id IS NULL AND bc.name = rc.name)))
     ORDER BY rc.id`,
    [batchId, uid],
  );
}
