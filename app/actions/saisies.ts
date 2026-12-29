"use server";

import { revalidatePath } from "next/cache";
import { all, one, run, CANCELLABLE, type Cancellable } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, compact, fr, nowStamp, num, today } from "@/lib/dates";
import { back, go, isoDate, numOrNull, txt } from "@/lib/form";
import { openNC } from "@/lib/nc";
import { ALLERGENS, CANCEL_REASONS, DECISIONS, FATES, FREQUENCES, NC_CATEGORIES } from "@/lib/ref";
import { LEVEL_TEXT, ncLevel, setNcBatches } from "@/lib/nc";
import { recordFromFields, type Result } from "@/lib/releves";
import { typeOf } from "@/lib/recipe-types";

const done = (path: string, ok: string): never => {
  revalidatePath("/", "layout");
  go(path, { ok });
};

/** Fin d'une saisie de relevé : retour avec le message, ou avec l'erreur à corriger */
const finish = (path: string, r: Result): never => (r.ok ? done(path, r.msg) : go(path, { erreur: r.erreur }));

/* ---------------- Réceptions ---------------- */

export async function addReception(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/receptions");
  const kind = ["lait_ferme", "emballage", "matiere"].includes(txt(f, "kind")) ? txt(f, "kind") : "matiere";
  let supplierId = Number(txt(f, "supplier_id")) || 0;
  const newSupplier = txt(f, "new_supplier");
  // Lait de la ferme : fournisseur interne, créé au premier usage
  if (kind === "lait_ferme" && !supplierId && !newSupplier) {
    const own = await one<{ id: number }>("SELECT id FROM suppliers WHERE user_id = ? AND kind = 'interne'", [s.uid]);
    supplierId = own ? Number(own.id) : Number((await run("INSERT INTO suppliers (user_id, name, statut, kind) VALUES (?, 'Lait de la ferme', 'Production de la ferme', 'interne')", [s.uid])).lastInsertRowid);
  }
  if (newSupplier) {
    const r = await run("INSERT INTO suppliers (user_id, name, statut) VALUES (?, ?, ?)", [s.uid, newSupplier, txt(f, "new_statut")]);
    supplierId = Number(r.lastInsertRowid);
  }
  const sup = await one<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE id = ? AND user_id = ?", [supplierId, s.uid]);
  if (!sup) go(ret, { erreur: "Choisissez ou ajoutez le fournisseur." });
  const product = txt(f, "product");
  if (!product) go(ret, { erreur: "Indiquez le produit reçu." });

  const visualOk = txt(f, "visual") !== "non";
  const decision = txt(f, "decision") in DECISIONS ? txt(f, "decision") : visualOk ? "accepte" : "refuse";
  const action = txt(f, "action");
  if ((!visualOk || decision !== "accepte") && !action) {
    go(ret, { erreur: "Réception non conforme : décrivez ce qui ne va pas et ce que vous faites." });
  }
  const author = txt(f, "author");
  await run(
    `INSERT INTO receptions (user_id, supplier_id, product, lot, dlc, quantity, temp, visual_ok, decision, bl_ref, author, created_at, kind)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.uid, sup!.id, product, txt(f, "lot"), txt(f, "dlc"), txt(f, "quantity"), numOrNull(f, "temp"), visualOk ? 1 : 0, decision, txt(f, "bl_ref"), author, nowStamp(), kind],
  );
  if (!visualOk || decision !== "accepte") {
    await openNC({
      uid: s.uid,
      source: "reception",
      description: `Réception ${DECISIONS[decision].toLowerCase()} : ${product} de ${sup!.name}${txt(f, "lot") ? ` (lot ${txt(f, "lot")})` : ""}.`,
      action,
      author,
      category: "matieres",
      level: 1,
    });
  }
  done(ret, `Réception enregistrée : ${product}.`);
}

/* ---------------- Recettes ---------------- */

function recipeFields(f: FormData) {
  const name = txt(f, "name");
  const code =
    (txt(f, "code") || name.replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 2))
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase()
      .slice(0, 4) || "LT";
  const allergens = f
    .getAll("allergens")
    .map(String)
    .filter((k) => ALLERGENS.some((a) => a.key === k))
    .join(",");
  return {
    name,
    code,
    ingredients: txt(f, "ingredients"),
    allergens,
    dlc_days: Math.max(0, Math.min(3650, Number(txt(f, "dlc_days")) || 7)),
    dlc_type: txt(f, "dlc_type") === "DDM" ? "DDM" : "DLC",
    storage: txt(f, "storage") || "À conserver entre 0 et +4 °C",
    net_weight: txt(f, "net_weight"),
    raw_milk: f.get("raw_milk") ? 1 : 0,
  };
}

/**
 * Fiche produit, diagramme, points critiques et analyses, enregistrés ensemble (création ou modification).
 * Points critiques et analyses gardent leur identifiant d'une modification à l'autre (les enregistrements des lots y restent liés) ;
 * les lots déjà fabriqués gardent leurs valeurs (copiées dans batch_checks).
 * Première fiche après le démarrage (first) : retour sur « Mes relevés ».
 */
export async function saveRecipe(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id")) || 0;
  const first = txt(f, "first") === "1";
  const category = typeOf(txt(f, "category"))?.key ?? "";
  const q = [category ? `type=${category}` : "", first ? "premiere=1" : ""].filter(Boolean).join("&");
  const form = id ? `/recettes/${id}` : `/recettes/nouvelle${q ? `?${q}` : ""}`;
  const r = recipeFields(f);
  if (!r.name) go(form, { erreur: "Donnez un nom au produit." });

  const col = (k: string) => f.getAll(k).map((v) => String(v).trim());
  const dec = (v: string | undefined) => {
    const n = Number(String(v ?? "").replace(",", "."));
    return v && Number.isFinite(n) ? n : null;
  };
  // Points critiques : colonnes aux noms répétés, dans l'ordre
  const cIds = col("chk_id"), units = col("chk_unit"), mins = col("chk_min"), maxs = col("chk_max"), acts = col("chk_action");
  const checks = col("chk_name")
    .map((name, i) => ({ id: Number(cIds[i]) || 0, name, unit: units[i] ?? "", min: dec(mins[i]), max: dec(maxs[i]), action: acts[i] ?? "" }))
    .filter((c) => c.name)
    .slice(0, 30);
  const bad = checks.find((c) => c.min !== null && c.max !== null && c.min > c.max);
  if (bad) go(form, { erreur: `« ${bad.name} » : le mini doit être inférieur au maxi.` });
  // Analyses rattachées au produit
  const aIds = col("an_id"), aKinds = col("an_kind"), aEvery = col("an_every"), aGerms = col("an_germs");
  const analyses = col("an_label")
    .map((label, i) => ({
      id: Number(aIds[i]) || 0,
      label,
      kind: aKinds[i] === "dlc" ? "dlc" : "produit",
      every: [1, 2, 3, 6, 12].includes(Number(aEvery[i])) ? Number(aEvery[i]) : 3,
      germs: aGerms[i] ?? "",
    }))
    .filter((a) => a.label)
    .slice(0, 10);
  // Diagramme : JSON des étapes, vide = pas de diagramme
  let steps: { label: string; detail: string; critical: boolean }[] | null = null;
  try {
    const raw = txt(f, "diagram");
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        steps = arr
          .map((x) => ({ label: String(x?.label ?? "").trim().slice(0, 120), detail: String(x?.detail ?? "").trim().slice(0, 200), critical: !!x?.critical }))
          .filter((x) => x.label)
          .slice(0, 40);
      }
    }
  } catch {
    steps = null;
  }

  let rid = id;
  if (id) {
    const own = await one("SELECT id FROM recipes WHERE id = ? AND user_id = ?", [id, s.uid]);
    if (!own) go("/recettes", { erreur: "Fiche introuvable." });
    await run(
      `UPDATE recipes SET name = ?, code = ?, ingredients = ?, allergens = ?, dlc_days = ?, dlc_type = ?, storage = ?, net_weight = ?, raw_milk = ?, category = ?
       WHERE id = ? AND user_id = ?`,
      [r.name, r.code, r.ingredients, r.allergens, r.dlc_days, r.dlc_type, r.storage, r.net_weight, r.raw_milk, category, id, s.uid],
    );
  } else {
    const res = await run(
      `INSERT INTO recipes (user_id, name, code, ingredients, allergens, dlc_days, dlc_type, storage, net_weight, raw_milk, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.uid, r.name, r.code, r.ingredients, r.allergens, r.dlc_days, r.dlc_type, r.storage, r.net_weight, r.raw_milk, category],
    );
    rid = Number(res.lastInsertRowid);
  }

  // Points critiques : mis à jour, ajoutés, retirés
  const oldC = await all<{ id: number }>("SELECT id FROM recipe_checks WHERE recipe_id = ? AND user_id = ?", [rid, s.uid]);
  const keepC = new Set<number>();
  for (const c of checks) {
    if (c.id && oldC.some((o) => o.id === c.id)) {
      keepC.add(c.id);
      await run("UPDATE recipe_checks SET name = ?, unit = ?, min_val = ?, max_val = ?, action = ? WHERE id = ? AND user_id = ?", [c.name, c.unit, c.min, c.max, c.action, c.id, s.uid]);
    } else {
      await run("INSERT INTO recipe_checks (user_id, recipe_id, name, unit, min_val, max_val, action, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
        s.uid, rid, c.name, c.unit, c.min, c.max, c.action, nowStamp(),
      ]);
    }
  }
  for (const o of oldC) if (!keepC.has(o.id)) await run("DELETE FROM recipe_checks WHERE id = ? AND user_id = ?", [o.id, s.uid]);

  // Analyses du produit : dans le plan de contrôle et d'analyse, rattachées à la recette
  const oldA = await all<{ id: number }>("SELECT id FROM analysis_plan WHERE recipe_id = ? AND user_id = ? AND archived = 0", [rid, s.uid]);
  const keepA = new Set<number>();
  for (const a of analyses) {
    if (a.id && oldA.some((o) => o.id === a.id)) {
      keepA.add(a.id);
      await run("UPDATE analysis_plan SET label = ?, target_kind = ?, every_months = ?, germs = ? WHERE id = ? AND user_id = ?", [a.label, a.kind, a.every, a.germs, a.id, s.uid]);
    } else {
      await run("INSERT INTO analysis_plan (user_id, label, target_kind, germs, per_month, every_months, recipe_id) VALUES (?, ?, ?, ?, 1, ?, ?)", [
        s.uid, a.label, a.kind, a.germs, a.every, rid,
      ]);
    }
  }
  for (const o of oldA) if (!keepA.has(o.id)) await run("UPDATE analysis_plan SET archived = 1 WHERE id = ? AND user_id = ?", [o.id, s.uid]);

  // Diagramme : remplacé en entier
  const dg = await one<{ id: number }>("SELECT id FROM recipe_diagrams WHERE recipe_id = ? AND user_id = ?", [rid, s.uid]);
  if (dg) await run("DELETE FROM diagram_steps WHERE diagram_id = ? AND user_id = ?", [dg.id, s.uid]);
  if (!steps || steps.length === 0) {
    if (dg) await run("DELETE FROM recipe_diagrams WHERE id = ? AND user_id = ?", [dg.id, s.uid]);
  } else {
    let did = dg?.id;
    if (!did) {
      const res = await run("INSERT INTO recipe_diagrams (user_id, recipe_id, created_at) VALUES (?, ?, ?)", [s.uid, rid, nowStamp()]);
      did = Number(res.lastInsertRowid);
    }
    for (const [i, st] of steps.entries()) {
      await run("INSERT INTO diagram_steps (user_id, diagram_id, position, label, detail, critical) VALUES (?, ?, ?, ?, ?, ?)", [
        s.uid, did, i + 1, st.label, st.detail, st.critical ? 1 : 0,
      ]);
    }
  }

  if (first) done("/", `Fiche « ${r.name} » créée. Votre PMS est prêt.`);
  if (!id) done("/recettes", `Fiche « ${r.name} » créée.`);
  done(`/recettes/${rid}`, "Fiche produit enregistrée. Les lots déjà fabriqués gardent leurs informations.");
}

export async function archiveRecipe(f: FormData) {
  const s = await requireUser();
  await run("UPDATE recipes SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  await run("UPDATE analysis_plan SET archived = 1 WHERE recipe_id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done("/recettes", "Produit archivé.");
}

/* ---------------- Fabrication ---------------- */

export async function createBatch(f: FormData) {
  const s = await requireUser();
  const r = await one<{ id: number; code: string; name: string; dlc_days: number }>(
    "SELECT id, code, name, dlc_days FROM recipes WHERE id = ? AND user_id = ? AND archived = 0",
    [Number(txt(f, "recipe_id")), s.uid],
  );
  if (!r) go("/fabrication", { erreur: "Choisissez une recette." });
  const recipe = r!;
  const checks = await all<{ id: number; name: string; unit: string; min_val: number | null; max_val: number | null }>(
    "SELECT id, name, unit, min_val, max_val FROM recipe_checks WHERE recipe_id = ? AND user_id = ? ORDER BY id",
    [recipe.id, s.uid],
  );
  // Points critiques : ceux déjà mesurés sont enregistrés tout de suite, les autres le seront depuis la page du lot
  const values = checks.filter((c) => txt(f, `check_${c.id}`) !== "").map((c) => {
    const v = numOrNull(f, `check_${c.id}`);
    const conform = v !== null && (c.min_val === null || v >= Number(c.min_val)) && (c.max_val === null || v <= Number(c.max_val));
    return { c, v, conform };
  });
  const back = `/fabrication?recette=${recipe.id}`;
  const missing = values.find((x) => x.v === null);
  if (missing) go(back, { erreur: `« ${missing.c.name} » : saisissez un nombre.` });
  const bad = values.filter((x) => !x.conform);
  const action = txt(f, "action");
  if (bad.length && !action) {
    go(back, {
      erreur: `${bad.map((x) => `${x.c.name} : ${num(x.v)} ${x.c.unit}`).join(", ")} hors limites. Décrivez l'action corrective et le devenir du lot.`,
    });
  }

  const madeOn = isoDate(txt(f, "made_on"), today());
  const prefix = `${recipe.code}-${compact(madeOn)}-`;
  const count = await one<{ n: number }>("SELECT COUNT(*) AS n FROM batches WHERE user_id = ? AND code LIKE ?", [s.uid, `${prefix}%`]);
  const code = prefix + String(Number(count?.n ?? 0) + 1).padStart(2, "0");
  const author = txt(f, "author");
  const qn = numOrNull(f, "qty_made");
  const qtyMade = qn !== null && qn > 0 ? Math.round(qn) : null;

  const res = await run(
    `INSERT INTO batches (user_id, recipe_id, code, made_on, quantity, raw_lots, dlc, notes, author, created_at, qty_made, milk_l)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      s.uid, recipe.id, code, madeOn, txt(f, "quantity") || (qtyMade ? String(qtyMade) : ""), txt(f, "raw_lots"),
      addDays(madeOn, Number(recipe.dlc_days)), txt(f, "notes"), author, nowStamp(), qtyMade, numOrNull(f, "milk_l"),
    ],
  );
  const batchId = Number(res.lastInsertRowid);

  // Lots de matières premières choisis parmi les réceptions
  const inputs = f.getAll("inputs").map((x) => Number(x)).filter(Boolean);
  for (const rid of inputs) {
    const ok = await one("SELECT id FROM receptions WHERE id = ? AND user_id = ?", [rid, s.uid]);
    if (ok) await run("INSERT INTO batch_inputs (user_id, batch_id, reception_id) VALUES (?, ?, ?)", [s.uid, batchId, rid]);
  }
  for (const x of values) {
    await run(
      `INSERT INTO batch_checks (user_id, batch_id, check_id, name, unit, min_val, max_val, value, conform, action, author, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.uid, batchId, x.c.id, x.c.name, x.c.unit, x.c.min_val, x.c.max_val, x.v, x.conform ? 1 : 0, x.conform ? "" : action, author, nowStamp()],
    );
  }
  if (bad.length) {
    await openNC({
      uid: s.uid,
      source: "fabrication",
      description: `Lot ${code} (${recipe.name}) : ${bad.map((x) => `${x.c.name} ${num(x.v)} ${x.c.unit}`).join(", ")} hors limites.`,
      batchCodes: code,
      action,
      author,
      category: "fabrication",
      level: 1,
    });
  }
  const left = checks.length - values.length;
  done(
    `/lots/${batchId}`,
    `Lot ${code} créé.${bad.length ? " Une non-conformité a été ouverte." : ""}${left === 1 ? " 1 point critique à saisir ci-dessous quand il sera mesuré." : left > 1 ? ` ${left} points critiques à saisir ci-dessous quand ils seront mesurés.` : ""}`,
  );
}

/**
 * Enregistrement d'un point critique sur un lot, depuis la fiche produit.
 * Hors limites : action corrective obligatoire et non-conformité ouverte sur le lot.
 */
export async function recordCriticalPoint(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/lots");
  const c = await one<{ id: number; recipe_id: number; name: string; unit: string; min_val: number | null; max_val: number | null }>(
    "SELECT id, recipe_id, name, unit, min_val, max_val FROM recipe_checks WHERE id = ? AND user_id = ?",
    [Number(txt(f, "check_id")), s.uid],
  );
  const b = await one<{ id: number; code: string; recipe_id: number; name: string }>(
    "SELECT b.id, b.code, b.recipe_id, r.name FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.id = ? AND b.user_id = ? AND b.cancelled_at IS NULL",
    [Number(txt(f, "batch_id")), s.uid],
  );
  if (!c || !b || c.recipe_id !== b.recipe_id) go(ret, { erreur: "Lot ou point critique introuvable." });
  const point = c!, lot = b!;
  const v = numOrNull(f, "value");
  if (v === null) go(ret, { erreur: `« ${point.name} » : saisissez la valeur mesurée.` });
  const value = v!;
  const already = await one("SELECT id FROM batch_checks WHERE batch_id = ? AND check_id = ? AND user_id = ?", [lot.id, point.id, s.uid]);
  if (already) go(ret, { erreur: `« ${point.name} » est déjà enregistré pour le lot ${lot.code}.` });
  const conform = (point.min_val === null || value >= Number(point.min_val)) && (point.max_val === null || value <= Number(point.max_val));
  const action = txt(f, "action");
  if (!conform && !action) {
    go(ret, { erreur: `${point.name} : ${num(value)} ${point.unit} hors limites. Décrivez l'action corrective et le devenir du lot.` });
  }
  const author = txt(f, "author");
  await run(
    `INSERT INTO batch_checks (user_id, batch_id, check_id, name, unit, min_val, max_val, value, conform, action, author, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.uid, lot.id, point.id, point.name, point.unit, point.min_val, point.max_val, value, conform ? 1 : 0, conform ? "" : action, author, nowStamp()],
  );
  if (!conform) {
    await openNC({
      uid: s.uid,
      source: "fabrication",
      description: `Lot ${lot.code} (${lot.name}) : ${point.name} ${num(value)} ${point.unit} hors limites.`,
      batchCodes: lot.code,
      action,
      author,
      category: "fabrication",
      level: 1,
    });
  }
  done(ret, `${point.name} enregistré pour le lot ${lot.code}${conform ? " : conforme." : ". Une non-conformité a été ouverte."}`);
}

/**
 * Corrige une valeur de point critique déjà enregistrée (erreur de saisie, mesure refaite).
 * L'ancienne valeur, son auteur, la date et le motif restent visibles sur le lot pour le contrôle.
 */
export async function correctCriticalPoint(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/lots");
  const c = await one<{ id: number; batch_id: number; name: string; unit: string; min_val: number | null; max_val: number | null; value: number; author: string; created_at: string; corrections: string; code: string; recipe: string }>(
    `SELECT bc.id, bc.batch_id, bc.name, bc.unit, bc.min_val, bc.max_val, bc.value, bc.author, bc.created_at, bc.corrections, b.code, r.name AS recipe
     FROM batch_checks bc JOIN batches b ON b.id = bc.batch_id JOIN recipes r ON r.id = b.recipe_id
     WHERE bc.id = ? AND bc.user_id = ? AND b.cancelled_at IS NULL`,
    [Number(txt(f, "id")), s.uid],
  );
  if (!c) go(ret, { erreur: "Point critique introuvable." });
  const point = c!;
  const v = numOrNull(f, "value");
  if (v === null) go(ret, { erreur: `« ${point.name} » : saisissez la nouvelle valeur.` });
  const value = v!;
  if (value === Number(point.value)) go(ret, { erreur: `« ${point.name} » : la valeur n'a pas changé.` });
  const reason = txt(f, "reason");
  if (!reason) go(ret, { erreur: `« ${point.name} » : indiquez pourquoi vous corrigez la valeur.` });
  const conform = (point.min_val === null || value >= Number(point.min_val)) && (point.max_val === null || value <= Number(point.max_val));
  const action = txt(f, "action");
  if (!conform && !action) {
    go(ret, { erreur: `${point.name} : ${num(value)} ${point.unit} hors limites. Décrivez l'action corrective et le devenir du lot.` });
  }
  const author = txt(f, "author");
  const now = nowStamp();
  const line = `${num(Number(point.value))} ${point.unit}`.trim() + ` (saisi le ${fr(point.created_at)}${point.author ? ` par ${point.author}` : ""}), corrigé le ${fr(now)}${author ? ` par ${author}` : ""} : ${reason}`;
  await run(
    "UPDATE batch_checks SET value = ?, conform = ?, action = ?, author = ?, created_at = ?, corrections = ? WHERE id = ? AND user_id = ?",
    [value, conform ? 1 : 0, conform ? "" : action, author, now, [point.corrections, line].filter(Boolean).join("\n"), point.id, s.uid],
  );
  if (!conform) {
    await openNC({
      uid: s.uid,
      source: "fabrication",
      description: `Lot ${point.code} (${point.recipe}) : ${point.name} ${num(value)} ${point.unit} hors limites.`,
      batchCodes: point.code,
      action,
      author,
      category: "fabrication",
      level: 1,
    });
  }
  done(ret, `${point.name} corrigé pour le lot ${point.code}${conform ? " : conforme." : ". Une non-conformité a été ouverte."} L'ancienne valeur reste visible.`);
}

/* ---------------- Ventes ---------------- */

/** « 120 » ou « 120 pots » → 120 ; texte sans nombre → null */
function qtyNum(v: string): number | null {
  const m = v.replace(",", ".").match(/\d+(\.\d+)?/);
  return m ? Math.round(Number(m[0])) : null;
}

export async function addSale(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/ventes");
  const batch = await one<{ id: number; code: string }>(
    "SELECT id, code FROM batches WHERE id = ? AND user_id = ? AND cancelled_at IS NULL",
    [Number(txt(f, "batch_id")), s.uid],
  );
  if (!batch) go(ret, { erreur: "Choisissez le lot vendu." });
  let clientId = Number(txt(f, "client_id")) || 0;
  const newClient = txt(f, "new_client");
  if (newClient) {
    const r = await run("INSERT INTO clients (user_id, name, address, distance_km) VALUES (?, ?, ?, ?)", [
      s.uid,
      newClient,
      txt(f, "new_address"),
      numOrNull(f, "new_distance"),
    ]);
    clientId = Number(r.lastInsertRowid);
  }
  const client = await one<{ id: number; name: string; distance_km: number | null }>(
    "SELECT id, name, distance_km FROM clients WHERE id = ? AND user_id = ?",
    [clientId, s.uid],
  );
  if (!client) go(ret, { erreur: "Choisissez ou ajoutez le client." });
  await run(
    "INSERT INTO sales (user_id, batch_id, client_id, sold_on, quantity, temp, author, created_at, qty_num) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [s.uid, batch!.id, client!.id, isoDate(txt(f, "sold_on"), today()), txt(f, "quantity"), numOrNull(f, "temp"), txt(f, "author"), nowStamp(), qtyNum(txt(f, "quantity"))],
  );
  const far = client!.distance_km !== null && Number(client!.distance_km) > 80;
  if (txt(f, "to_bl") === "1") {
    const last = await one<{ id: number }>("SELECT MAX(id) AS id FROM sales WHERE user_id = ?", [s.uid]);
    if (last) done(`/bl/${last.id}`, `Vente du lot ${batch!.code} à ${client!.name} enregistrée.`);
  }
  done(ret, `Vente du lot ${batch!.code} à ${client!.name} enregistrée.${far ? " Attention : client à plus de 80 km (limite de la dérogation)." : ""}`);
}

/* ---------------- Relevés ---------------- */

export async function addEquipment(f: FormData) {
  const s = await requireUser();
  const name = txt(f, "name");
  const min = numOrNull(f, "min_temp");
  const max = numOrNull(f, "max_temp");
  const ret = back(f, "/releves");
  if (!name || min === null || max === null || min > max) go(ret, { erreur: "Nom, température mini et maxi obligatoires (mini ≤ maxi)." });
  await run("INSERT INTO equipment (user_id, name, min_temp, max_temp, description) VALUES (?, ?, ?, ?, ?)", [s.uid, name, min, max, txt(f, "description")]);
  done(ret, `Enceinte « ${name} » ajoutée.`);
}

export async function archiveEquipment(f: FormData) {
  const s = await requireUser();
  await run("UPDATE equipment SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/releves"), "Enceinte retirée de la liste.");
}

export async function addReading(f: FormData) {
  const s = await requireUser();
  finish(back(f, "/releves"), await recordFromFields(s.uid, "reading", f));
}

export async function addCleaningPlan(f: FormData) {
  const s = await requireUser();
  const zone = txt(f, "zone");
  const ret = back(f, "/releves");
  if (!zone) go(ret, { erreur: "Indiquez la zone ou le matériel." });
  const freq = txt(f, "frequency") in FREQUENCES ? txt(f, "frequency") : "jour";
  await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product, method, assignee) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid, zone, freq, txt(f, "product"), txt(f, "method"), txt(f, "assignee"),
  ]);
  done(ret, `« ${zone} » ajouté au plan de nettoyage.`);
}

export async function archiveCleaningPlan(f: FormData) {
  const s = await requireUser();
  await run("UPDATE cleaning_plan SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/releves"), "Ligne retirée du plan de nettoyage.");
}

export async function addCleaning(f: FormData) {
  const s = await requireUser();
  finish(back(f, "/releves"), await recordFromFields(s.uid, "cleaning", f));
}

/** Relevé d'un contrôle prévu (maintenance, nuisibles, autre) ou relevé ponctuel (« Ajouter un relevé ») */
export async function addControlRecord(f: FormData) {
  const s = await requireUser();
  finish(back(f, "/releves"), await recordFromFields(s.uid, "control", f));
}

export async function addDailyCheck(f: FormData) {
  const s = await requireUser();
  finish(back(f, "/"), await recordFromFields(s.uid, "check", f));
}

/* ---------------- Non-conformités ---------------- */

export async function addNC(f: FormData) {
  const s = await requireUser();
  const form = "/non-conformites/nouvelle";
  let description = txt(f, "description");
  if (!description) go(form, { erreur: "Décrivez ce qui s'est passé." });
  const category = txt(f, "category") in NC_CATEGORIES ? txt(f, "category") : "";
  if (category === "autre") {
    const other = txt(f, "category_other");
    if (!other) go(form, { erreur: "« Autre » : précisez de quoi il s'agit." });
    description = `${other} : ${description}`;
  }
  const where = ["chez_moi", "vendus"].includes(txt(f, "where")) ? txt(f, "where") : "";
  const danger = ["non", "oui", "doute"].includes(txt(f, "danger")) ? txt(f, "danger") : "";
  const level = ncLevel(where, danger);
  const batchIds = f.getAll("batch_ids").map((x) => Number(x));
  await openNC({
    uid: s.uid,
    source: txt(f, "source") === "reclamation" || category === "reclamation" ? "reclamation" : "manuel",
    description,
    batchIds,
    action: txt(f, "action"),
    author: txt(f, "author"),
    category,
    level,
    where,
    danger,
    prevention: txt(f, "prevention"),
  });
  done("/non-conformites", level >= 2 ? `Non-conformité ouverte, niveau ${level} : ${LEVEL_TEXT[level]}` : "Non-conformité ouverte.");
}

export async function updateNC(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id"));
  const nc = await one<{ closed_at: string | null }>("SELECT closed_at FROM nonconformities WHERE id = ? AND user_id = ?", [id, s.uid]);
  if (!nc) go("/non-conformites", { erreur: "Non-conformité introuvable." });
  if (nc!.closed_at) go(`/non-conformites/${id}`, { erreur: "Cette non-conformité est clôturée." });
  const fate = txt(f, "product_fate") in FATES ? txt(f, "product_fate") : "";
  const close = txt(f, "close") === "1";
  if (close && (!txt(f, "action") || !fate)) {
    go(`/non-conformites/${id}`, { erreur: "Pour clôturer, renseignez l'action corrective et le devenir du produit." });
  }
  await run(
    "UPDATE nonconformities SET action = ?, product_fate = ?, ddpp = ?, closed_at = ? WHERE id = ? AND user_id = ?",
    [txt(f, "action"), fate, txt(f, "ddpp"), close ? nowStamp() : null, id, s.uid],
  );
  await setNcBatches(s.uid, id, f.getAll("batch_ids").map((x) => Number(x)));
  done(`/non-conformites/${id}`, close ? "Non-conformité clôturée." : "Non-conformité mise à jour.");
}

/* ---------------- Analyses ---------------- */

export async function addAnalysis(f: FormData) {
  const s = await requireUser();
  const target = txt(f, "target");
  const germ = txt(f, "germ");
  const result = txt(f, "result");
  if (!target || !germ || !result) go("/analyses", { erreur: "Produit ou surface, germe et résultat sont obligatoires." });
  const conform = txt(f, "conform") !== "non";
  const author = txt(f, "author");
  const batchCode = txt(f, "batch_code");
  await run(
    `INSERT INTO analyses (user_id, lab, sampled_on, target, batch_code, germ, result, conform, report_ref, author, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.uid, txt(f, "lab"), isoDate(txt(f, "sampled_on"), today()), target, batchCode, germ, result, conform ? 1 : 0, txt(f, "report_ref"), author, nowStamp()],
  );
  if (!conform) {
    await openNC({
      uid: s.uid,
      source: "analyse",
      description: `Analyse non conforme : ${germ} sur ${target}${batchCode ? ` (lot ${batchCode})` : ""}, résultat ${result}.`,
      batchCodes: batchCode,
      author,
    });
  }
  done("/analyses", conform ? "Analyse enregistrée." : "Analyse non conforme enregistrée : une non-conformité a été ouverte.");
}

/* ---------------- Annulation (jamais de suppression) ---------------- */

export async function cancelEntry(f: FormData) {
  const s = await requireUser();
  const table = txt(f, "table") as Cancellable;
  const ret = back(f, "/");
  if (!CANCELLABLE.includes(table)) go(ret, { erreur: "Action impossible." });
  const preset = txt(f, "reason_preset");
  const reason = [CANCEL_REASONS.includes(preset) ? preset : "", txt(f, "reason")].filter(Boolean).join(" : ");
  if (!reason) go(ret, { erreur: "Indiquez pourquoi vous annulez cette saisie." });
  await run(`UPDATE ${table} SET cancelled_at = ?, cancel_reason = ?, cancelled_by = ? WHERE id = ? AND user_id = ? AND cancelled_at IS NULL`, [
    nowStamp(),
    reason,
    txt(f, "author"),
    Number(txt(f, "id")),
    s.uid,
  ]);
  done(ret, "Saisie annulée. Elle reste visible, barrée, dans le registre.");
}
