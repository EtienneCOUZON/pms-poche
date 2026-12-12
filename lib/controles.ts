import { all, one, run } from "@/lib/db";
import { addDays, nowStamp, today, weekStart } from "@/lib/dates";
import { openNC } from "@/lib/nc";
import type { Result } from "@/lib/releves";

/**
 * Contrôles prévus dans les plans de maintenance, de gestion des nuisibles et « autres »,
 * et relevés ponctuels (« Ajouter un relevé ») de tous les types. Chaque relevé est conforme ou non :
 * non conforme = une non-conformité s'ouvre.
 */

/** Types de relevés ponctuels. plan = types qui ont leur propre plan de contrôles (table controls) */
export const RECORD_KINDS = {
  temperature: { label: "Température", nc: "froid", plan: false },
  nettoyage: { label: "Nettoyage", nc: "nettoyage", plan: false },
  maintenance: { label: "Maintenance", nc: "materiel", plan: true },
  nuisibles: { label: "Nuisibles", nc: "nuisibles", plan: true },
  analyse: { label: "Contrôle", nc: "analyse", plan: false },
  autre: { label: "Autre", nc: "autre", plan: true },
} as const;
export type RecordKind = keyof typeof RECORD_KINDS;
export type PlanKind = "maintenance" | "nuisibles" | "autre";
export const PLAN_KINDS: PlanKind[] = ["maintenance", "nuisibles", "autre"];

export const CONTROL_FREQ: Record<string, string> = {
  jour: "Chaque jour",
  semaine: "Chaque semaine",
  mois: "Chaque mois",
  trimestre: "Chaque trimestre",
  semestre: "Chaque semestre",
  an: "Chaque année",
  date: "Une seule fois",
};

const MONTHS: Record<string, number> = { mois: 1, trimestre: 3, semestre: 6, an: 12 };

/** Début de la période en cours (jour, semaine, mois, trimestre…) */
function periodStart(freq: string, d: string): string {
  if (freq === "jour") return d;
  if (freq === "semaine") return weekStart(d);
  const every = MONTHS[freq];
  if (!every) return "";
  const m = Number(d.slice(5, 7)) - 1;
  const start = m - (m % every);
  return `${d.slice(0, 4)}-${String(start + 1).padStart(2, "0")}-01`;
}

/** Date suivante d'un passage, selon la fréquence */
function nextDate(iso: string, freq: string): string {
  if (freq === "jour") return addDays(iso, 1);
  if (freq === "semaine") return addDays(iso, 7);
  const every = MONTHS[freq];
  if (!every) return iso;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + every, Math.min(d, 28)));
  return dt.toISOString().slice(0, 10);
}

export type Control = {
  id: number;
  kind: PlanKind;
  label: string;
  frequency: string;
  next_on: string;
  notes: string;
  last: string | null;
  last_conform: number | null;
  due: boolean;
};

/** Contrôles prévus, avec leur dernier relevé et s'ils sont à faire aujourd'hui */
export async function controlsToday(uid: number, kind?: PlanKind): Promise<Control[]> {
  const d = today();
  const rows = await all<Omit<Control, "due">>(
    `SELECT c.id, c.kind, c.label, c.frequency, c.next_on, c.notes,
       r.created_at AS last, r.conform AS last_conform
     FROM controls c
     LEFT JOIN control_records r ON r.id = (
       SELECT id FROM control_records WHERE control_id = c.id AND cancelled_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 1)
     WHERE c.user_id = ? AND c.archived = 0${kind ? " AND c.kind = ?" : ""} ORDER BY c.next_on = '', c.next_on, c.id`,
    kind ? [uid, kind] : [uid],
  );
  return rows.map((r) => {
    const lastDay = r.last ? r.last.slice(0, 10) : "";
    // Avec une date de passage : à faire à partir de cette date, tant qu'il n'est pas noté. Sinon : une fois par période.
    const due = r.next_on
      ? r.next_on <= d && lastDay < r.next_on
      : r.frequency !== "date" && lastDay < periodStart(r.frequency, d);
    return { ...r, due };
  });
}

/** Note un relevé : d'un contrôle prévu (controlId) ou ponctuel (kind + intitulé). `at` = heure du téléphone hors ligne. */
export async function recordControl(
  uid: number,
  o: { controlId: number | null; kind: string; label: string; value: string; conform: boolean; notes: string; proof: string; author: string },
  at = nowStamp(),
  offline = false,
): Promise<Result> {
  let kind = (o.kind in RECORD_KINDS ? o.kind : "autre") as RecordKind;
  let label = o.label;
  let ctl: { id: number; kind: PlanKind; label: string; frequency: string; next_on: string } | null = null;
  if (o.controlId) {
    ctl = await one("SELECT id, kind, label, frequency, next_on FROM controls WHERE id = ? AND user_id = ?", [o.controlId, uid]);
    if (!ctl) return { ok: false, erreur: "Contrôle introuvable." };
    kind = ctl.kind;
    label = ctl.label;
  }
  if (!label) return { ok: false, erreur: "Indiquez l'intitulé du relevé." };
  let notes = o.notes;
  if (!o.conform && !notes) {
    if (!offline) return { ok: false, erreur: `${label} : non conforme. Décrivez ce qui ne va pas.` };
    notes = "Saisi hors ligne : à préciser";
  }
  await run(
    "INSERT INTO control_records (user_id, control_id, kind, label, value, conform, notes, proof, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [uid, ctl?.id ?? null, kind, label, o.value, o.conform ? 1 : 0, notes, o.proof, o.author, at],
  );
  // Passage daté et récurrent : on avance à la prochaine date
  if (ctl?.next_on) {
    let next = ctl.frequency === "date" ? "" : ctl.next_on;
    while (next && next <= at.slice(0, 10)) next = nextDate(next, ctl.frequency);
    await run("UPDATE controls SET next_on = ? WHERE id = ? AND user_id = ?", [next, ctl.id, uid]);
  }
  if (!o.conform) {
    await openNC({
      uid,
      source: "controle",
      description: `${RECORD_KINDS[kind].label} · ${label}${o.value ? ` (${o.value})` : ""} : ${notes}`,
      author: o.author,
      category: RECORD_KINDS[kind].nc,
      level: 1,
    });
  }
  return { ok: true, msg: `${label} : enregistré${o.conform ? "." : ", non-conformité ouverte."}` };
}

/** Relevés en attente : résultats d'analyse attendus, passages prévus dans les 30 jours, instruments à régler */
export async function pending(uid: number) {
  const d = today();
  const [samples, upcoming, instruments] = await Promise.all([
    all<{ id: number; target: string; sent_on: string; lab: string }>(
      "SELECT id, target, sent_on, lab FROM samples WHERE user_id = ? AND status = 'attente' AND cancelled_at IS NULL ORDER BY sent_on, id",
      [uid],
    ),
    all<{ id: number; kind: PlanKind; label: string; next_on: string }>(
      "SELECT id, kind, label, next_on FROM controls WHERE user_id = ? AND archived = 0 AND next_on > ? AND next_on <= ? ORDER BY next_on, id",
      [uid, d, addDays(d, 30)],
    ),
    all<{ id: number; name: string }>("SELECT id, name FROM instruments WHERE user_id = ? AND archived = 0 AND status = 'a_regler' ORDER BY id", [uid]),
  ]);
  return { samples, upcoming, instruments };
}
