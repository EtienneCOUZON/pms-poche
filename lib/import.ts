/**
 * Import des relevés précédents (saisie à l'unité ou fichier Excel) : contrôle de chaque ligne puis enregistrement.
 * Les lignes déjà présentes (même date et mêmes valeurs) sont ignorées : un fichier peut être importé deux fois sans doublon.
 * Les relevés hors limites importés n'ouvrent pas de non-conformité : elles s'importent dans leur propre catégorie.
 */
import { all, one, run } from "@/lib/db";
import { addDays, compact, nowStamp } from "@/lib/dates";
import { DECISIONS, ENTRY_KINDS, FATES, NC_CATEGORIES } from "@/lib/ref";
import { catOf, matchRef, norm, type Field, type RefKind } from "@/lib/import-defs";

export type Row = { line: number; v: Record<string, string> };
export type ImportResult = { added: number; skipped: number; errors: { line: number; msg: string }[] };

class LineError extends Error {}
const fail = (msg: string): never => {
  throw new LineError(msg);
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Numéro de série Excel (jours depuis le 30/12/1899, fraction = heure) → "AAAA-MM-JJ" et "HH:MM" */
function fromSerial(v: number): { date: string; time: string } {
  const days = Math.floor(v);
  const mins = Math.round((v - days) * 1440);
  const dt = new Date(Date.UTC(1899, 11, 30 + days));
  return {
    date: `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`,
    time: mins ? `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}` : "",
  };
}

/** Heure : "8:30", "08h30", "8h", "14:05:00", fraction Excel → "HH:MM" ("" si absente, erreur si illisible) */
export function parseTime(s: string, label = "Heure"): string {
  const t = s.trim().toLowerCase();
  if (!t) return "";
  if (/^0?[.,]\d+$/.test(t)) {
    const mins = Math.round(Number(t.replace(",", ".")) * 1440);
    return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
  }
  const m = t.match(/^(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?(?::\d{2})?$/);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) fail(`${label} illisible : « ${s} » (attendu 08:30).`);
  return `${pad(Number(m![1]))}:${pad(Number(m![2] ?? 0))}`;
}

/** Date : "16/03/2025", "16-03-25", "2025-03-16", avec une heure éventuelle, ou numéro de série Excel */
export function parseDate(s: string, label = "Date"): { date: string; time: string } {
  const t = s.trim();
  let r: { date: string; time: string } | null = null;
  if (/^\d{4,5}([.,]\d+)?$/.test(t)) r = fromSerial(Number(t.replace(",", ".")));
  else {
    const fr = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})(?:[ T]+(.+))?$/);
    const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(.+?))?(?:Z|[+-]\d{2}:?\d{2})?$/);
    const m = fr ? { d: fr[1], m: fr[2], y: fr[3], rest: fr[4] } : iso ? { d: iso[3], m: iso[2], y: iso[1], rest: iso[4] } : null;
    if (m) {
      const y = m.y.length === 2 ? 2000 + Number(m.y) : Number(m.y);
      r = { date: `${y}-${pad(Number(m.m))}-${pad(Number(m.d))}`, time: m.rest ? parseTime(m.rest.replace(/\.\d+$/, ""), label) : "" };
    }
  }
  if (!r) return fail(`${label} illisible : « ${s} » (attendu JJ/MM/AAAA).`);
  const [y, mo, d] = r.date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || y < 1990) fail(`${label} impossible : « ${s} ».`);
  if (r.date > nowStamp().slice(0, 10)) fail(`${label} dans le futur : « ${s} ».`);
  return r;
}

export function parseNum(s: string, label: string): number | null {
  const t = s.trim().replace(/\s/g, "").replace(",", ".").replace("−", "-").replace(/°c?$/i, "").replace(/°/g, "");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) fail(`${label} : « ${s} » n'est pas un nombre.`);
  return n;
}

/** Oui / non : "oui", "conforme", "ok", "x", "1", "vrai"… ; null si vide */
export function parseBool(s: string, label: string): boolean | null {
  const n = norm(s);
  if (!n) return null;
  if (["oui", "o", "yes", "y", "ok", "c", "conforme", "1", "x", "vrai", "true", "bon", "satisfaisant", "ras", "fait", "v"].includes(n) || s.trim() === "✓" || s.trim() === "✔") return true;
  if (["non", "n", "no", "nok", "nc", "non conforme", "0", "faux", "false", "mauvais", "non satisfaisant", "pas ok", "ko"].includes(n) || s.trim() === "✗") return false;
  return fail(`${label} : « ${s} », répondez oui ou non.`);
}

/** Choix dans une liste : clé, libellé, ou début du libellé */
export function parseChoice(s: string, choices: Record<string, string>, label: string): string {
  const n = norm(s);
  if (!n) return "";
  for (const [k, l] of Object.entries(choices)) if (norm(k) === n || norm(l) === n) return k;
  const hit = Object.entries(choices).filter(([k, l]) => norm(l).startsWith(n) || n.startsWith(norm(l)) || norm(k).startsWith(n));
  if (hit.length === 1) return hit[0][0];
  return fail(`${label} : « ${s} » inconnu (${Object.values(choices).join(", ")}).`);
}

type Items = { id: number; name: string; code?: string }[];

/** Éléments du compte pour une colonne « ref » : enceintes, instruments, fiches produits */
export async function refItems(uid: number, kind: RefKind): Promise<Items> {
  if (kind === "equipment") return all("SELECT id, name FROM equipment WHERE user_id = ? ORDER BY archived, name", [uid]);
  if (kind === "instrument") return all("SELECT id, name FROM instruments WHERE user_id = ? ORDER BY archived, name", [uid]);
  return all("SELECT id, name, code FROM recipes WHERE user_id = ? ORDER BY archived, name", [uid]);
}

/** "@12" (choisi dans la liste) ou nom écrit dans le fichier → identifiant */
function resolveRef(raw: string, items: Items, f: Field): number {
  const t = raw.trim();
  if (/^@\d+$/.test(t)) {
    const id = Number(t.slice(1));
    if (items.some((i) => Number(i.id) === id)) return id;
  }
  const id = matchRef(t, items.map((i) => ({ ...i, id: Number(i.id) })));
  if (id === null) fail(`${f.label} « ${t} » introuvable : choisissez à quoi elle correspond.`);
  return id!;
}

const stamp = (d: { date: string; time: string }, heure: string) => `${d.date} ${heure || d.time || "12:00"}`;

/** Une ligne : contrôle des champs, doublon éventuel, enregistrement. Renvoie false si la ligne existe déjà. */
async function importRow(uid: number, cat: string, v: Record<string, string>, refs: Record<string, Items>, defaultAuthor: string): Promise<boolean> {
  const def = catOf(cat)!;
  const g = (k: string) => (v[k] ?? "").trim();
  for (const f of def.fields) if (f.required && !g(f.key)) fail(`${f.label} manquant.`);
  const label = (k: string) => def.fields.find((f) => f.key === k)!.label;
  const date = () => parseDate(g("date"), label("date"));
  const at = () => stamp(date(), parseTime(g("heure")));
  const author = g("auteur") || defaultAuthor;
  const ref = (k: string) => resolveRef(g(k), refs[k] ?? [], def.fields.find((f) => f.key === k)!);
  const exists = async (sql: string, args: (string | number | null)[]) => !!(await one(sql, [uid, ...args]));

  switch (cat) {
    case "temperatures": {
      const id = ref("enceinte");
      const e = (await one<{ min_temp: number; max_temp: number }>("SELECT min_temp, max_temp FROM equipment WHERE id = ? AND user_id = ?", [id, uid]))!;
      const value = parseNum(g("temperature"), label("temperature"))!;
      const when = at();
      if (await exists("SELECT 1 FROM readings WHERE user_id = ? AND equipment_id = ? AND created_at = ? AND value = ? AND cancelled_at IS NULL", [id, when, value])) return false;
      const conform = value >= Number(e.min_temp) && value <= Number(e.max_temp);
      await run("INSERT INTO readings (user_id, equipment_id, value, conform, action, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [uid, id, value, conform ? 1 : 0, g("action"), author, when]);
      return true;
    }
    case "nettoyages": {
      const zone = g("zone");
      const when = at();
      const conform = parseBool(g("conforme"), label("conforme")) ?? true;
      if (await exists("SELECT 1 FROM cleanings WHERE user_id = ? AND zone = ? AND created_at = ? AND cancelled_at IS NULL", [zone, when])) return false;
      const plan = (await all<{ id: number; zone: string }>("SELECT id, zone FROM cleaning_plan WHERE user_id = ?", [uid])).find((p) => norm(p.zone) === norm(zone));
      await run("INSERT INTO cleanings (user_id, plan_id, zone, notes, author, created_at, conform) VALUES (?, ?, ?, ?, ?, ?, ?)", [uid, plan ? Number(plan.id) : null, plan?.zone ?? zone, g("notes"), author, when, conform ? 1 : 0]);
      return true;
    }
    case "controles": {
      const kind = parseChoice(g("type"), { maintenance: "Maintenance", nuisibles: "Nuisibles", autre: "Autre" }, label("type")) || "autre";
      const intitule = g("intitule");
      const when = at();
      const conform = parseBool(g("conforme"), label("conforme")) ?? true;
      if (await exists("SELECT 1 FROM control_records WHERE user_id = ? AND label = ? AND created_at = ? AND cancelled_at IS NULL", [intitule, when])) return false;
      const ctl = (await all<{ id: number; label: string }>("SELECT id, label FROM controls WHERE user_id = ? AND kind = ?", [uid, kind])).find((c) => norm(c.label) === norm(intitule));
      await run(
        "INSERT INTO control_records (user_id, control_id, kind, label, value, conform, notes, proof, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?)",
        [uid, ctl ? Number(ctl.id) : null, kind, ctl?.label ?? intitule, g("valeur"), conform ? 1 : 0, g("notes"), author, when],
      );
      return true;
    }
    case "mesures": {
      const id = ref("instrument");
      const i = (await one<{ kind: string; tolerance: number }>("SELECT kind, tolerance FROM instruments WHERE id = ? AND user_id = ?", [id, uid]))!;
      const reading = parseNum(g("lecture"), label("lecture"))!;
      let reference = parseNum(g("reference"), label("reference"));
      if (reference === null) {
        if (i.kind !== "phmetre") fail("Valeur de référence manquante.");
        reference = 7;
      }
      const when = at();
      if (await exists("SELECT 1 FROM instrument_checks WHERE user_id = ? AND instrument_id = ? AND created_at = ? AND reading = ? AND cancelled_at IS NULL", [id, when, reading])) return false;
      const gap = Math.round(Math.abs(reading - reference) * 100) / 100;
      await run("INSERT INTO instrument_checks (user_id, instrument_id, reference, reading, gap, ok, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
        uid, id, reference, reading, gap, gap <= Number(i.tolerance) ? 1 : 0, author, when,
      ]);
      return true;
    }
    case "analyses": {
      const d = date();
      const result = g("resultat");
      let conform = parseBool(g("conforme"), label("conforme"));
      if (conform === null) {
        const r = norm(result);
        conform = !(r.includes("non conforme") || r.startsWith("present") || r.startsWith("detecte") || r === "positif");
      }
      if (await exists("SELECT 1 FROM analyses WHERE user_id = ? AND sampled_on = ? AND target = ? AND germ = ? AND result = ? AND cancelled_at IS NULL", [d.date, g("objet"), g("germe"), result])) return false;
      await run(
        `INSERT INTO analyses (user_id, lab, sampled_on, target, batch_code, germ, result, conform, report_ref, author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, g("labo"), d.date, g("objet"), g("lot"), g("germe"), result, conform ? 1 : 0, g("rapport"), author, stamp(d, "")],
      );
      return true;
    }
    case "non-conformites": {
      const when = stamp(date(), "");
      const description = g("description");
      const category = parseChoice(g("categorie"), NC_CATEGORIES, label("categorie"));
      const lvl = parseNum(g("niveau"), label("niveau"));
      if (lvl !== null && ![1, 2, 3].includes(lvl)) fail("Niveau : 1, 2 ou 3.");
      const fate = parseChoice(g("devenir"), FATES, label("devenir"));
      const closed = g("cloture") ? stamp(parseDate(g("cloture"), label("cloture")), "") : null;
      if (await exists("SELECT 1 FROM nonconformities WHERE user_id = ? AND description = ? AND substr(created_at, 1, 10) = ?", [description, when.slice(0, 10)])) return false;
      const res = await run(
        `INSERT INTO nonconformities (user_id, source, description, batch_codes, action, product_fate, closed_at, author, created_at, category, level, prevention)
         VALUES (?, 'manuel', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, description, g("lots"), g("action"), fate, closed, author, when, category, lvl ?? 1, g("prevention")],
      );
      const ncId = Number(res.lastInsertRowid);
      for (const code of g("lots").split(/[,;\s]+/).filter(Boolean)) {
        const b = await one<{ id: number }>("SELECT id FROM batches WHERE user_id = ? AND code = ?", [uid, code]);
        if (b) await run("INSERT OR IGNORE INTO nonconformity_batches (nc_id, batch_id, user_id) VALUES (?, ?, ?)", [ncId, Number(b.id), uid]);
      }
      return true;
    }
    case "lots": {
      const recipeId = ref("produit");
      const r = (await one<{ code: string; dlc_days: number }>("SELECT code, dlc_days FROM recipes WHERE id = ? AND user_id = ?", [recipeId, uid]))!;
      const made = date().date;
      let code = g("code");
      if (code && (await exists("SELECT 1 FROM batches WHERE user_id = ? AND code = ?", [code]))) return false;
      if (!code) {
        const prefix = `${r.code}-${compact(made)}-`;
        const n = await one<{ n: number }>("SELECT COUNT(*) AS n FROM batches WHERE user_id = ? AND code LIKE ?", [uid, `${prefix}%`]);
        code = prefix + String(Number(n?.n ?? 0) + 1).padStart(2, "0");
      }
      const dlc = g("dlc") ? parseDate(g("dlc").replace(/^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}).*$/, "$1"), label("dlc")).date : addDays(made, Number(r.dlc_days));
      const qty = g("quantite");
      const qn = qty.match(/^\d+/);
      await run(
        `INSERT INTO batches (user_id, recipe_id, code, made_on, quantity, raw_lots, dlc, notes, author, created_at, qty_made)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, recipeId, code, made, qty, g("matieres"), dlc, g("notes"), author, `${made} 12:00`, qn ? Number(qn[0]) : null],
      );
      return true;
    }
    case "entrees": {
      const kind = parseChoice(g("type"), ENTRY_KINDS, label("type")) || "matiere";
      const when = stamp(date(), "");
      const visual = parseBool(g("conforme"), label("conforme")) ?? true;
      const decision = parseChoice(g("decision"), DECISIONS, label("decision")) || (visual ? "accepte" : "refuse");
      const supName = g("fournisseur");
      let supplierId: number;
      if (!supName) {
        if (kind !== "lait_ferme") fail("Fournisseur manquant.");
        const own = await one<{ id: number }>("SELECT id FROM suppliers WHERE user_id = ? AND kind = 'interne'", [uid]);
        supplierId = own ? Number(own.id) : Number((await run("INSERT INTO suppliers (user_id, name, statut, kind) VALUES (?, 'Lait de la ferme', 'Production de la ferme', 'interne')", [uid])).lastInsertRowid);
      } else {
        const sup = (await all<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE user_id = ?", [uid])).find((x) => norm(x.name) === norm(supName));
        supplierId = sup ? Number(sup.id) : Number((await run("INSERT INTO suppliers (user_id, name) VALUES (?, ?)", [uid, supName])).lastInsertRowid);
      }
      if (await exists("SELECT 1 FROM receptions WHERE user_id = ? AND supplier_id = ? AND product = ? AND lot = ? AND substr(created_at, 1, 10) = ? AND cancelled_at IS NULL", [supplierId, g("produit"), g("lot"), when.slice(0, 10)])) return false;
      await run(
        `INSERT INTO receptions (user_id, supplier_id, product, lot, dlc, quantity, temp, visual_ok, decision, bl_ref, author, created_at, kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uid, supplierId, g("produit"), g("lot"), g("dlc"), g("quantite"), parseNum(g("temperature"), label("temperature")), visual ? 1 : 0, decision, g("bl"), author, when, kind],
      );
      return true;
    }
    case "ventes": {
      const d = date().date;
      const b = await one<{ id: number }>("SELECT id FROM batches WHERE user_id = ? AND code = ? AND cancelled_at IS NULL", [uid, g("lot")]);
      if (!b) fail(`Lot « ${g("lot")} » introuvable : importez d'abord vos lots.`);
      const clientName = g("client");
      const c = (await all<{ id: number; name: string }>("SELECT id, name FROM clients WHERE user_id = ?", [uid])).find((x) => norm(x.name) === norm(clientName));
      const clientId = c ? Number(c.id) : Number((await run("INSERT INTO clients (user_id, name) VALUES (?, ?)", [uid, clientName])).lastInsertRowid);
      const qty = g("quantite");
      if (await exists("SELECT 1 FROM sales WHERE user_id = ? AND batch_id = ? AND client_id = ? AND sold_on = ? AND quantity = ? AND cancelled_at IS NULL", [Number(b!.id), clientId, d, qty])) return false;
      const qn = qty.match(/^\d+/);
      await run(
        "INSERT INTO sales (user_id, batch_id, client_id, sold_on, quantity, temp, author, created_at, qty_num, bl_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [uid, Number(b!.id), clientId, d, qty, parseNum(g("temperature"), label("temperature")), author, `${d} 12:00`, qn ? Number(qn[0]) : null, g("bl")],
      );
      return true;
    }
  }
  return fail("Catégorie inconnue.");
}

/** Importe des lignes d'une catégorie. Une ligne en erreur n'empêche pas les autres. */
export async function importRows(uid: number, cat: string, rows: Row[], defaultAuthor = ""): Promise<ImportResult> {
  const def = catOf(cat);
  const out: ImportResult = { added: 0, skipped: 0, errors: [] };
  if (!def) return { ...out, errors: [{ line: 0, msg: "Catégorie inconnue." }] };
  const refs: Record<string, Items> = {};
  for (const f of def.fields) if (f.type === "ref" && f.ref) refs[f.key] = await refItems(uid, f.ref);
  for (const r of rows) {
    try {
      if (await importRow(uid, cat, r.v ?? {}, refs, defaultAuthor)) out.added++;
      else out.skipped++;
    } catch (e) {
      if (!(e instanceof LineError)) throw e;
      out.errors.push({ line: r.line, msg: e.message });
    }
  }
  return out;
}
