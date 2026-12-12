import { all, one } from "@/lib/db";
import { today } from "@/lib/dates";
import { cleaningPlanToday, equipmentToday, type Eq, type PlanLine } from "@/lib/today";

export type InstrumentDue = { id: number; name: string; description: string; kind: string; tolerance: number; frequency: string; status: string; last: string | null; due: boolean };
export type AnalysisDue = { id: number; label: string; description: string; per_month: number; every_months: number; done: number; left: number };

/** Instruments de mesure et leur contrôle : « à faire » selon la fréquence (mois, ou avant chaque utilisation) */
export async function instrumentsToday(uid: number): Promise<InstrumentDue[]> {
  const d = today();
  const rows = await all<Omit<InstrumentDue, "due">>(
    `SELECT i.id, i.name, i.description, i.kind, i.tolerance, i.frequency, i.status,
       (SELECT MAX(created_at) FROM instrument_checks c WHERE c.instrument_id = i.id AND c.cancelled_at IS NULL) AS last
     FROM instruments i WHERE i.user_id = ? AND i.archived = 0 ORDER BY i.id`,
    [uid],
  );
  return rows.map((r) => {
    const since = r.frequency === "utilisation" ? d : d.slice(0, 8) + "01";
    return { ...r, tolerance: Number(r.tolerance), due: !r.last || r.last.slice(0, 10) < since };
  });
}

/** Plan d'analyses : prélèvements restant à faire (ce mois, ou sur la période pour une analyse trimestrielle, annuelle…) */
export async function analysesDue(uid: number): Promise<AnalysisDue[]> {
  const d = today();
  const plan = await all<{ id: number; label: string; description: string; per_month: number; every_months: number }>(
    "SELECT id, label, description, per_month, every_months FROM analysis_plan WHERE user_id = ? AND archived = 0 ORDER BY id",
    [uid],
  );
  const out: AnalysisDue[] = [];
  for (const p of plan) {
    // Fenêtre : le mois en cours, ou les N derniers mois pour une analyse trimestrielle, semestrielle…
    const every = Math.max(1, Number(p.every_months) || 1);
    const start = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - every, 1);
    const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-01`;
    const n = await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM samples WHERE user_id = ? AND plan_id = ? AND cancelled_at IS NULL AND sent_on >= ?",
      [uid, p.id, from],
    );
    const done = Number(n?.n ?? 0);
    out.push({ ...p, done, left: Math.max(0, Number(p.per_month) - done) });
  }
  return out;
}

export async function openNcCount(uid: number): Promise<number> {
  const r = await one<{ n: number }>("SELECT COUNT(*) AS n FROM nonconformities WHERE user_id = ? AND closed_at IS NULL", [uid]);
  return Number(r?.n ?? 0);
}

export type Today = {
  equipments: Eq[];
  cleaning: PlanLine[];
  instruments: InstrumentDue[];
  analyses: AnalysisDue[];
};

/** Tout ce que le plan de l'atelier demande pour aujourd'hui */
export async function planToday(uid: number): Promise<Today> {
  const [equipments, cleaning, instruments, analyses] = await Promise.all([
    equipmentToday(uid),
    cleaningPlanToday(uid),
    instrumentsToday(uid),
    analysesDue(uid),
  ]);
  return { equipments, cleaning, instruments, analyses };
}

/** Dernier contrôle visuel du jour (ou null s'il n'est pas fait) */
export async function dailyCheckToday(uid: number) {
  return one<{ ok: number; notes: string; created_at: string }>(
    "SELECT ok, notes, created_at FROM daily_checks WHERE user_id = ? AND day = ? AND cancelled_at IS NULL ORDER BY id DESC LIMIT 1",
    [uid, today()],
  );
}
