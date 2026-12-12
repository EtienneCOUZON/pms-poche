import { all } from "@/lib/db";
import { today, weekStart } from "@/lib/dates";

export type Eq = { id: number; name: string; min_temp: number; max_temp: number; value: number | null; conform: number | null; at: string | null };
export type PlanLine = { id: number; zone: string; frequency: string; product: string; last: string | null; due: boolean };

/** Enceintes avec leur dernier relevé du jour */
export async function equipmentToday(uid: number) {
  const d = today();
  return all<Eq>(
    `SELECT e.id, e.name, e.min_temp, e.max_temp, r.value, r.conform, r.created_at AS at
     FROM equipment e
     LEFT JOIN readings r ON r.id = (
       SELECT id FROM readings WHERE equipment_id = e.id AND cancelled_at IS NULL AND created_at LIKE ? ORDER BY created_at DESC LIMIT 1)
     WHERE e.user_id = ? AND e.archived = 0 ORDER BY e.name`,
    [`${d}%`, uid],
  );
}

/** Plan de nettoyage, avec ce qui est à faire aujourd'hui selon la fréquence */
export async function cleaningPlanToday(uid: number): Promise<PlanLine[]> {
  const d = today();
  const rows = await all<Omit<PlanLine, "due">>(
    `SELECT p.id, p.zone, p.frequency, COALESCE(NULLIF(p.method, ''), p.product) AS product,
       (SELECT MAX(created_at) FROM cleanings c WHERE c.plan_id = p.id AND c.cancelled_at IS NULL) AS last
     FROM cleaning_plan p WHERE p.user_id = ? AND p.archived = 0 ORDER BY p.id`,
    [uid],
  );
  const since: Record<string, string> = { jour: d, semaine: weekStart(d), mois: d.slice(0, 8) + "01" };
  // « Après chaque fabrication » : due si un lot a été créé aujourd'hui après le dernier nettoyage
  const lastBatch = await all<{ at: string }>(
    "SELECT MAX(created_at) AS at FROM batches WHERE user_id = ? AND cancelled_at IS NULL AND made_on = ?",
    [uid, d],
  );
  const batchAt = lastBatch[0]?.at ?? null;
  return rows.map((r) => ({
    ...r,
    due:
      r.frequency === "fabrication"
        ? !!batchAt && (!r.last || r.last < batchAt)
        : r.frequency in since && (!r.last || r.last.slice(0, 10) < since[r.frequency]),
  }));
}
