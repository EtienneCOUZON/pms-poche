"use server";

import { revalidatePath } from "next/cache";
import { all, one, run, CANCELLABLE, type Cancellable } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, compact, nowStamp, num, today } from "@/lib/dates";
import { back, go, isoDate, numOrNull, txt } from "@/lib/form";
import { openNC } from "@/lib/nc";
import { ALLERGENS, CANCEL_REASONS, DECISIONS, FATES, FREQUENCES, NC_CATEGORIES } from "@/lib/ref";
import { ncLevel, setNcBatches } from "@/lib/nc";

const done = (path: string, ok: string): never => {
  revalidatePath("/", "layout");
  go(path, { ok });
};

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

export async function addRecipe(f: FormData) {
  const s = await requireUser();
  const r = recipeFields(f);
  if (!r.name) go("/recettes", { erreur: "Donnez un nom à la recette." });
  const res = await run(
    `INSERT INTO recipes (user_id, name, code, ingredients, allergens, dlc_days, dlc_type, storage, net_weight, raw_milk)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [s.uid, r.name, r.code, r.ingredients, r.allergens, r.dlc_days, r.dlc_type, r.storage, r.net_weight, r.raw_milk],
  );
  done(`/recettes/${Number(res.lastInsertRowid)}`, `Recette « ${r.name} » créée. Ajoutez ses points à surveiller si besoin.`);
}

export async function updateRecipe(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id"));
  const r = recipeFields(f);
  if (!r.name) go(`/recettes/${id}`, { erreur: "Donnez un nom à la recette." });
  await run(
    `UPDATE recipes SET name = ?, code = ?, ingredients = ?, allergens = ?, dlc_days = ?, dlc_type = ?, storage = ?, net_weight = ?, raw_milk = ?
     WHERE id = ? AND user_id = ?`,
    [r.name, r.code, r.ingredients, r.allergens, r.dlc_days, r.dlc_type, r.storage, r.net_weight, r.raw_milk, id, s.uid],
  );
  done(`/recettes/${id}`, "Recette mise à jour. Les lots déjà fabriqués gardent leurs informations.");
}

export async function addRecipeCheck(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "recipe_id"));
  const rec = await one("SELECT id FROM recipes WHERE id = ? AND user_id = ?", [id, s.uid]);
  const name = txt(f, "name");
  if (!rec || !name) go(`/recettes/${id}`, { erreur: "Nommez le point à surveiller." });
  const min = numOrNull(f, "min_val");
  const max = numOrNull(f, "max_val");
  if (min !== null && max !== null && min > max) go(`/recettes/${id}`, { erreur: "Le mini doit être inférieur au maxi." });
  await run("INSERT INTO recipe_checks (user_id, recipe_id, name, unit, min_val, max_val) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid,
    id,
    name,
    txt(f, "unit"),
    min,
    max,
  ]);
  done(`/recettes/${id}`, `Point « ${name} » ajouté : il sera demandé à chaque fabrication.`);
}

export async function removeRecipeCheck(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "recipe_id"));
  await run("DELETE FROM recipe_checks WHERE id = ? AND user_id = ?", [Number(txt(f, "check_id")), s.uid]);
  done(`/recettes/${id}`, "Point retiré de la recette (les lots déjà fabriqués gardent leurs valeurs).");
}

export async function archiveRecipe(f: FormData) {
  const s = await requireUser();
  await run("UPDATE recipes SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done("/recettes", "Recette archivée.");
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
  const values = checks.map((c) => {
    const v = numOrNull(f, `check_${c.id}`);
    const conform = v !== null && (c.min_val === null || v >= Number(c.min_val)) && (c.max_val === null || v <= Number(c.max_val));
    return { c, v, conform };
  });
  const back = `/fabrication?recette=${recipe.id}`;
  const missing = values.find((x) => x.v === null);
  if (missing) go(back, { erreur: `Saisissez la valeur de « ${missing.c.name} ».` });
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
      "INSERT INTO batch_checks (user_id, batch_id, name, unit, min_val, max_val, value, conform) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [s.uid, batchId, x.c.name, x.c.unit, x.c.min_val, x.c.max_val, x.v, x.conform ? 1 : 0],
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
  done(`/lots/${batchId}`, `Lot ${code} créé.${bad.length ? " Une non-conformité a été ouverte." : ""}`);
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
  await run("INSERT INTO equipment (user_id, name, min_temp, max_temp) VALUES (?, ?, ?, ?)", [s.uid, name, min, max]);
  done(ret, `Enceinte « ${name} » ajoutée.`);
}

export async function archiveEquipment(f: FormData) {
  const s = await requireUser();
  await run("UPDATE equipment SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/releves"), "Enceinte retirée de la liste.");
}

export async function addReading(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/releves");
  const eq = await one<{ id: number; name: string; min_temp: number; max_temp: number }>(
    "SELECT id, name, min_temp, max_temp FROM equipment WHERE id = ? AND user_id = ?",
    [Number(txt(f, "equipment_id")), s.uid],
  );
  if (!eq) go(ret, { erreur: "Choisissez l'enceinte." });
  const value = numOrNull(f, "value");
  if (value === null) go(ret, { erreur: "Saisissez la température." });
  const v = value!;
  const e = eq!;
  const conform = v >= Number(e.min_temp) && v <= Number(e.max_temp);
  // Actions rapides (cases à cocher) + précision libre
  const action = [...f.getAll("acts").map(String), txt(f, "action")].filter(Boolean).join(" · ");
  if (!conform && !action) {
    go(ret, { erreur: `${e.name} : ${num(v)} °C est hors limites (${num(e.min_temp)} à ${num(e.max_temp)} °C). Décrivez l'action corrective et le devenir des produits.` });
  }
  const author = txt(f, "author");
  await run("INSERT INTO readings (user_id, equipment_id, value, conform, action, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    s.uid,
    e.id,
    v,
    conform ? 1 : 0,
    action,
    author,
    nowStamp(),
  ]);
  if (!conform) {
    await openNC({ uid: s.uid, source: "temperature", description: `${e.name} à ${num(v)} °C (limites ${num(e.min_temp)} à ${num(e.max_temp)} °C).`, action, author, category: "froid", level: 2 });
  }
  done(ret, `${e.name} : ${num(v)} °C enregistré${conform ? "." : ", non-conformité ouverte."}`);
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
  const ret = back(f, "/releves");
  const planId = Number(txt(f, "plan_id")) || null;
  let zone = txt(f, "zone");
  if (planId) {
    const p = await one<{ zone: string }>("SELECT zone FROM cleaning_plan WHERE id = ? AND user_id = ?", [planId, s.uid]);
    if (p) zone = p.zone;
  }
  if (!zone) go(ret, { erreur: "Indiquez la zone nettoyée." });
  await run("INSERT INTO cleanings (user_id, plan_id, zone, notes, author, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid,
    planId,
    zone,
    txt(f, "notes"),
    txt(f, "author"),
    nowStamp(),
  ]);
  done(ret, `Nettoyage « ${zone} » enregistré.`);
}

export async function addDailyCheck(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/");
  const ok = txt(f, "ok") === "1";
  const notes = txt(f, "notes");
  if (!ok && !notes) go(ret, { erreur: "Décrivez ce qui ne va pas." });
  const author = txt(f, "author");
  await run("INSERT INTO daily_checks (user_id, day, ok, notes, author, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid,
    today(),
    ok ? 1 : 0,
    notes,
    author,
    nowStamp(),
  ]);
  if (!ok) await openNC({ uid: s.uid, source: "controle", description: `Contrôle visuel du jour : ${notes}`, author });
  done(ret, ok ? "Contrôles visuels du jour : RAS." : "Anomalie notée, non-conformité ouverte.");
}

/* ---------------- Non-conformités ---------------- */

export async function addNC(f: FormData) {
  const s = await requireUser();
  const description = txt(f, "description");
  if (!description) go("/non-conformites", { erreur: "Décrivez ce qui s'est passé." });
  const category = txt(f, "category") in NC_CATEGORIES ? txt(f, "category") : "";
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
  done("/non-conformites", level >= 2 ? `Non-conformité ouverte, niveau ${level} : voir « Faut-il prévenir la DDPP ? ».` : "Non-conformité ouverte.");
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
  done(ret, "Saisie annulée. Elle reste visible, barrée, dans l'historique.");
}
