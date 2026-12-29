import { all, one } from "@/lib/db";
import { fr } from "@/lib/dates";

/** Période sans activité : aucun relevé n'est attendu entre start_on et end_on (inclus) */
export type Pause = { id: number; start_on: string; end_on: string; reason: string; author: string; created_at: string };

export const PAUSE_REASONS = ["Congés", "Fermeture saisonnière", "Tarissement", "Pas de fabrication"];

/** Périodes (non annulées) qui touchent l'intervalle [from, to] */
export function pausesBetween(uid: number, from: string, to: string): Promise<Pause[]> {
  return all<Pause>(
    `SELECT id, start_on, end_on, reason, author, created_at FROM inactivity_periods
     WHERE user_id = ? AND cancelled_at IS NULL AND start_on <= ? AND end_on >= ? ORDER BY start_on`,
    [uid, to, from],
  );
}

/** Période en cours ce jour-là, s'il y en a une */
export function pauseOn(uid: number, day: string): Promise<Pause | null> {
  return one<Pause>(
    `SELECT id, start_on, end_on, reason, author, created_at FROM inactivity_periods
     WHERE user_id = ? AND cancelled_at IS NULL AND start_on <= ? AND end_on >= ? ORDER BY start_on LIMIT 1`,
    [uid, day, day],
  );
}

/** « du 01/08/2026 au 15/08/2026 » (ou « le 01/08/2026 » sur un seul jour) */
export const pauseSpan = (p: { start_on: string; end_on: string }) =>
  p.start_on === p.end_on ? `le ${fr(p.start_on)}` : `du ${fr(p.start_on)} au ${fr(p.end_on)}`;

/** Texte affiché dans les registres */
export const pauseText = (p: Pause) => `Sans activité ${pauseSpan(p)}${p.reason ? ` (${p.reason})` : ""} : aucun relevé attendu`;
