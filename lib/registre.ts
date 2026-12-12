import { all } from "@/lib/db";
import { num } from "@/lib/dates";
import type { Cancellable } from "@/lib/db";

/** Une ligne du registre des relevés */
export type Ligne = {
  ts: string;
  type: TypeKey;
  name: string;
  value: string;
  ok: boolean;
  author: string;
  detail: string;
  table: Cancellable;
  id: number;
  cancelled_at: string | null;
  cancel_reason: string | null;
  cancelled_by: string;
};

export const TYPES = {
  temperature: "Température",
  nettoyage: "Nettoyage et désinfection",
  maintenance: "Maintenance",
  nuisibles: "Nuisibles",
  controle: "Contrôle visuel",
  mesure: "Mesure de contrôle",
  analyse: "Analyse et contrôle",
  autre: "Autre",
} as const;

/** Type du registre d'un relevé noté dans control_records */
const RECORD_TYPE: Record<string, TypeKey> = {
  temperature: "temperature", nettoyage: "nettoyage", maintenance: "maintenance", nuisibles: "nuisibles", analyse: "analyse", autre: "autre",
};
export type TypeKey = keyof typeof TYPES;

type C = { id: number; author: string; created_at: string; cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string | null };

/** Tous les relevés entre deux dates (incluses), du plus récent au plus ancien. `only` : une seule saisie (table + id). */
export async function registre(uid: number, from: string, to: string, only?: { table: string; id: number }): Promise<Ligne[]> {
  const range = [uid, `${from} 00:00`, `${to} 23:59`];
  const want = (t: Cancellable) => !only || only.table === t;
  const one = (t: Cancellable) => (only && only.table === t ? ` AND x.id = ${Number(only.id)}` : "");
  const W = "x.user_id = ? AND x.created_at BETWEEN ? AND ?";
  const T = "x.id, x.author, x.created_at, x.cancelled_at, x.cancel_reason, x.cancelled_by";
  const [r, c, v, m, a, k] = await Promise.all([
    want("readings") ? all<C & { name: string; value: number; conform: number; action: string }>(
      `SELECT ${T}, e.name, x.value, x.conform, x.action FROM readings x JOIN equipment e ON e.id = x.equipment_id WHERE ${W}${one("readings")}`, range) : [],
    want("cleanings") ? all<C & { zone: string; notes: string; conform: number }>(`SELECT ${T}, x.zone, x.notes, x.conform FROM cleanings x WHERE ${W}${one("cleanings")}`, range) : [],
    want("daily_checks") ? all<C & { ok: number; notes: string }>(`SELECT ${T}, x.ok, x.notes FROM daily_checks x WHERE ${W}${one("daily_checks")}`, range) : [],
    want("instrument_checks") ? all<C & { name: string; gap: number; ok: number; kind: string }>(
      `SELECT ${T}, i.name, i.kind, x.gap, x.ok FROM instrument_checks x JOIN instruments i ON i.id = x.instrument_id WHERE ${W}${one("instrument_checks")}`, range) : [],
    want("analyses") ? all<C & { germ: string; target: string; result: string; conform: number; lab: string }>(
      `SELECT ${T}, x.germ, x.target, x.result, x.conform, x.lab FROM analyses x WHERE ${W}${one("analyses")}`, range) : [],
    want("control_records") ? all<C & { kind: string; label: string; value: string; conform: number; notes: string; proof: string }>(
      `SELECT ${T}, x.kind, x.label, x.value, x.conform, x.notes, x.proof FROM control_records x WHERE ${W}${one("control_records")}`, range) : [],
  ]);
  const base = (x: C, table: Cancellable) => ({
    ts: x.created_at, id: x.id, author: x.author ?? "", table,
    cancelled_at: x.cancelled_at, cancel_reason: x.cancel_reason, cancelled_by: x.cancelled_by ?? "",
  });
  const rows: Ligne[] = [
    ...r.map((x) => ({ ...base(x, "readings"), type: "temperature" as const, name: x.name, value: `${num(x.value)} °C`, ok: !!x.conform, detail: x.action })),
    ...c.map((x) => ({ ...base(x, "cleanings"), type: "nettoyage" as const, name: x.zone, value: x.conform ? "Conforme" : "Non conforme", ok: !!x.conform, detail: x.notes })),
    ...v.map((x) => ({ ...base(x, "daily_checks"), type: "controle" as const, name: "Contrôles visuels", value: x.ok ? "RAS" : "Anomalie", ok: !!x.ok, detail: x.notes })),
    ...m.map((x) => ({ ...base(x, "instrument_checks"), type: "mesure" as const, name: x.name, value: `Écart ${num(x.gap)}${x.kind === "phmetre" ? "" : " °C"}`, ok: !!x.ok, detail: "" })),
    ...a.map((x) => ({ ...base(x, "analyses"), type: "analyse" as const, name: `${x.germ} · ${x.target}`, value: x.result, ok: !!x.conform, detail: x.lab ? `Laboratoire : ${x.lab}` : "" })),
    ...k.map((x) => ({
      ...base(x, "control_records"), type: RECORD_TYPE[x.kind] ?? ("autre" as const), name: x.label,
      value: x.value || (x.conform ? "Conforme" : "Non conforme"), ok: !!x.conform,
      detail: [x.notes, x.proof ? `Preuve : ${x.proof}` : ""].filter(Boolean).join(" · "),
    })),
  ];
  return rows.sort((p, q) => (p.ts < q.ts ? 1 : p.ts > q.ts ? -1 : q.id - p.id));
}
