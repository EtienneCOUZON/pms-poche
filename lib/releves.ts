import { one, run } from "@/lib/db";
import { nowStamp, num } from "@/lib/dates";
import { openNC } from "@/lib/nc";
import { recordControl } from "@/lib/controles";

/** Résultat d'une saisie de relevé : message à afficher, ou erreur à corriger */
export type Result = { ok: true; msg: string } | { ok: false; erreur: string };

/** Note ajoutée quand un relevé hors limites a été saisi hors ligne sans action corrective */
const OFFLINE_ACTION = "Saisi hors ligne : action corrective à préciser";

/**
 * Relevés du quotidien (température, nettoyage, contrôles visuels).
 * Partagés par les formulaires en ligne et par la synchronisation des saisies faites hors ligne (`at` = heure du téléphone).
 */
export async function recordReading(
  uid: number,
  o: { equipmentId: number; value: number | null; action: string; author: string },
  at = nowStamp(),
  offline = false,
): Promise<Result> {
  const e = await one<{ id: number; name: string; min_temp: number; max_temp: number }>(
    "SELECT id, name, min_temp, max_temp FROM equipment WHERE id = ? AND user_id = ?",
    [o.equipmentId, uid],
  );
  if (!e) return { ok: false, erreur: "Choisissez l'enceinte." };
  if (o.value === null) return { ok: false, erreur: "Saisissez la température." };
  const v = o.value;
  const conform = v >= Number(e.min_temp) && v <= Number(e.max_temp);
  let action = o.action;
  if (!conform && !action) {
    if (!offline) {
      return {
        ok: false,
        erreur: `${e.name} : ${num(v)} °C est hors limites (${num(e.min_temp)} à ${num(e.max_temp)} °C). Décrivez l'action corrective et le devenir des produits.`,
      };
    }
    action = OFFLINE_ACTION;
  }
  await run("INSERT INTO readings (user_id, equipment_id, value, conform, action, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    uid, e.id, v, conform ? 1 : 0, action, o.author, at,
  ]);
  if (!conform) {
    await openNC({ uid, source: "temperature", description: `${e.name} à ${num(v)} °C (limites ${num(e.min_temp)} à ${num(e.max_temp)} °C).`, action, author: o.author, category: "froid", level: 2 });
  }
  return { ok: true, msg: `${e.name} : ${num(v)} °C enregistré${conform ? "." : ", non-conformité ouverte."}` };
}

export async function recordCleaning(
  uid: number,
  o: { planId: number | null; zone: string; notes: string; author: string; conform: boolean },
  at = nowStamp(),
  offline = false,
): Promise<Result> {
  let zone = o.zone;
  if (o.planId) {
    const p = await one<{ zone: string }>("SELECT zone FROM cleaning_plan WHERE id = ? AND user_id = ?", [o.planId, uid]);
    if (p) zone = p.zone;
  }
  if (!zone) return { ok: false, erreur: "Indiquez la zone nettoyée." };
  let notes = o.notes;
  if (!o.conform && !notes) {
    if (!offline) return { ok: false, erreur: `${zone} : non conforme. Décrivez ce qui ne va pas.` };
    notes = OFFLINE_ACTION;
  }
  await run("INSERT INTO cleanings (user_id, plan_id, zone, notes, author, created_at, conform) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    uid, o.planId, zone, notes, o.author, at, o.conform ? 1 : 0,
  ]);
  if (!o.conform) {
    await openNC({ uid, source: "controle", description: `Nettoyage « ${zone} » non conforme : ${notes}`, author: o.author, category: "nettoyage", level: 1 });
  }
  return { ok: true, msg: `Nettoyage « ${zone} » enregistré${o.conform ? "." : ", non-conformité ouverte."}` };
}

export async function recordDailyCheck(uid: number, o: { ok: boolean; notes: string; author: string }, at = nowStamp()): Promise<Result> {
  if (!o.ok && !o.notes) return { ok: false, erreur: "Décrivez ce qui ne va pas." };
  await run("INSERT INTO daily_checks (user_id, day, ok, notes, author, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    uid, at.slice(0, 10), o.ok ? 1 : 0, o.notes, o.author, at,
  ]);
  if (!o.ok) await openNC({ uid, source: "controle", description: `Contrôle visuel du jour : ${o.notes}`, author: o.author });
  return { ok: true, msg: o.ok ? "Contrôles visuels du jour : RAS." : "Anomalie notée, non-conformité ouverte." };
}

/** Lecture commune d'un formulaire de relevé (FormData en ligne, objet JSON hors ligne) */
type Fields = { get(k: string): unknown; getAll(k: string): unknown[] };
const str = (f: Fields, k: string) => String(f.get(k) ?? "").trim();
const numOrNull = (f: Fields, k: string) => {
  const v = str(f, k).replace(",", ".").replace("−", "-");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const KINDS = ["reading", "cleaning", "check", "control"] as const;
export type Kind = (typeof KINDS)[number];

export function recordFromFields(uid: number, kind: Kind, f: Fields, at?: string, offline = false): Promise<Result> {
  const author = str(f, "author");
  if (kind === "reading") {
    const action = [...f.getAll("acts").map(String), str(f, "action")].filter(Boolean).join(" · ");
    return recordReading(uid, { equipmentId: Number(str(f, "equipment_id")), value: numOrNull(f, "value"), action, author }, at, offline);
  }
  if (kind === "cleaning") {
    return recordCleaning(
      uid,
      { planId: Number(str(f, "plan_id")) || null, zone: str(f, "zone"), notes: str(f, "notes"), author, conform: str(f, "conform") !== "non" },
      at,
      offline,
    );
  }
  if (kind === "control") {
    const value = str(f, "value");
    return recordControl(
      uid,
      {
        controlId: Number(str(f, "control_id")) || null,
        kind: str(f, "kind"),
        label: str(f, "label"),
        value: value && str(f, "kind") === "temperature" ? `${value.replace(".", ",")} °C` : value,
        conform: str(f, "conform") !== "non",
        notes: str(f, "notes"),
        proof: str(f, "proof"),
        author,
      },
      at,
      offline,
    );
  }
  return recordDailyCheck(uid, { ok: str(f, "ok") === "1", notes: str(f, "notes"), author }, at);
}

/** Objet JSON { champ: valeur | valeurs[] } vu comme un FormData */
export function fieldsOf(o: Record<string, unknown>): Fields {
  return {
    get: (k) => (Array.isArray(o[k]) ? (o[k] as unknown[])[0] : o[k]),
    getAll: (k) => (Array.isArray(o[k]) ? (o[k] as unknown[]) : o[k] === undefined ? [] : [o[k]]),
  };
}
