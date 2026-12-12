import { all, one } from "@/lib/db";
import { analysesDue } from "@/lib/tasks";

/**
 * Prélèvements des analyses du plan.
 * Une analyse contient des prélèvements (analysis_points). À chaque période, on les fait un par un :
 * la série (samples, statut « prelevement ») se crée au premier prélèvement validé,
 * passe « attente » (résultat attendu) quand tous sont validés, puis « rendu » avec le résultat.
 * Une analyse sans prélèvement défini compte un seul prélèvement, à son nom.
 */

export type PlanInfo = { id: number; label: string; description: string; target_kind: string; germs: string; every_months: number; lab: string };
export type Point = { id: number | null; label: string; description: string };
export type PointDone = { id: number; point_id: number | null; label: string; done: number; comment: string; author: string; created_at: string };
export type Run = { id: number; plan_id: number | null; target: string; germs: string; lab: string; sent_on: string; status: string; notes: string };

export async function planInfo(uid: number, planId: number) {
  return one<PlanInfo>("SELECT id, label, description, target_kind, germs, every_months, lab FROM analysis_plan WHERE id = ? AND user_id = ?", [planId, uid]);
}

/** Prélèvements à faire pour une analyse (un seul, au nom de l'analyse, s'il n'y en a aucun de défini) */
export async function planPoints(uid: number, plan: { id: number; label: string }): Promise<Point[]> {
  const pts = await all<Point>("SELECT id, label, description FROM analysis_points WHERE user_id = ? AND plan_id = ? AND archived = 0 ORDER BY id", [uid, plan.id]);
  return pts.length ? pts : [{ id: null, label: plan.label, description: "" }];
}

/** Série de prélèvements en cours pour une analyse */
export async function openRun(uid: number, planId: number) {
  return one<Run>(
    "SELECT id, plan_id, target, germs, lab, sent_on, status, notes FROM samples WHERE user_id = ? AND plan_id = ? AND status = 'prelevement' AND cancelled_at IS NULL ORDER BY id DESC LIMIT 1",
    [uid, planId],
  );
}

export async function runPoints(uid: number, sampleId: number) {
  return all<PointDone>("SELECT id, point_id, label, done, comment, author, created_at FROM sample_points WHERE user_id = ? AND sample_id = ? ORDER BY id", [uid, sampleId]);
}

/** Un prélèvement est-il déjà validé dans la série ? */
export const isDone = (p: Point, done: PointDone[]) => done.some((d) => (p.id === null ? d.point_id === null && d.label === p.label : d.point_id === p.id));

export type AnalysisTodo = { id: number; label: string; total: number; done: number; target_kind: string };
export type ResultWait = { id: number; label: string; sent_on: string; plan_id: number | null };

/** À prélever (série pas commencée et due sur la période, ou commencée) et résultats attendus */
export async function analysisWork(uid: number): Promise<{ todo: AnalysisTodo[]; waiting: ResultWait[] }> {
  const due = await analysesDue(uid);
  const todo: AnalysisTodo[] = [];
  for (const p of due) {
    const runIt = await openRun(uid, p.id);
    if (!runIt && p.left <= 0) continue;
    const total = (await planPoints(uid, p)).length;
    const done = runIt ? (await runPoints(uid, runIt.id)).length : 0;
    todo.push({ id: p.id, label: p.label, total, done: Math.min(done, total), target_kind: p.target_kind });
  }
  const waiting = await all<ResultWait>(
    "SELECT id, target AS label, sent_on, plan_id FROM samples WHERE user_id = ? AND status = 'attente' AND cancelled_at IS NULL ORDER BY sent_on, id",
    [uid],
  );
  return { todo, waiting };
}
