"use server";

import { revalidatePath } from "next/cache";
import { one, run } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { nowStamp, today } from "@/lib/dates";
import { back, go, isoDate, numOrNull, txt } from "@/lib/form";
import { openNC } from "@/lib/nc";
import { FILIERES, FREQUENCES, INSTRUMENT_KINDS, MOVE_KINDS, SELLS_TO, TEAM_SIZES } from "@/lib/ref";
import { getProfile } from "@/lib/profile";
import { CONTROL_FREQ, PLAN_KINDS, type PlanKind } from "@/lib/controles";
import { defaultsFor, suggestFlex, suggestStatut } from "@/lib/onboarding";
import { isDone, openRun, planInfo, planPoints, runPoints, type Run, kindOf } from "@/lib/analyses";

// Actions de l'évolution « maquette v2 » : démarrage, plan, instruments, prélèvements, mouvements de stock.
// Mêmes règles que saisies.ts : date, heure et auteur automatiques, jamais de suppression (annulation avec motif).

const done = (path: string, ok: string): never => {
  revalidatePath("/", "layout");
  go(path, { ok });
};

/* ---------------- Démarrage (4 étapes : produits, activité, étapes, valeurs) ---------------- */

export async function saveFilieres(f: FormData) {
  const s = await requireUser();
  const list = f.getAll("filieres").map(String).filter((k) => k in FILIERES);
  if (list.length === 0) go("/demarrage?etape=1", { erreur: "Choisissez au moins une activité." });
  await run("UPDATE users SET filieres = ? WHERE id = ?", [list.join(","), s.uid]);
  go("/demarrage?etape=2");
}

export async function saveActivite(f: FormData) {
  const s = await requireUser();
  const p = await getProfile(s.uid);
  const sells = txt(f, "sells_to");
  const team = txt(f, "team_size");
  if (!(sells in SELLS_TO) || !(team in TEAM_SIZES)) go("/demarrage?etape=2", { erreur: "Répondez aux deux premières questions." });
  const limitsOk = txt(f, "limits") !== "non";
  const flex = f.has("flex") ? txt(f, "flex") !== "non" : suggestFlex(team);
  // Le statut proposé n'écrase pas un statut déjà confirmé dans la fiche atelier (agrément saisi)
  const cur = await one<{ statut: string; agrement: string }>("SELECT statut, agrement FROM users WHERE id = ?", [s.uid]);
  const statut = cur?.agrement ? cur.statut : suggestStatut(p.filieres, sells, limitsOk);
  await run("UPDATE users SET sells_to = ?, team_size = ?, statut = ?, flex = ?, limits_ok = ? WHERE id = ?", [sells, team, statut, flex ? 1 : 0, limitsOk ? 1 : 0, s.uid]);
  go("/demarrage?etape=3");
}

/** Étape 3 : les étapes recommandées. Cochée = à faire ; décochée = déjà faite ou inutile pour vous. */
/** Coche ou décoche une étape de mise en place depuis « Mon plan » */
export async function toggleStep(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id"));
  const row = await one<{ status: string }>("SELECT status FROM setup_steps WHERE id = ? AND user_id = ?", [id, s.uid]);
  if (!row) go("/plan");
  const next = row?.status === "done" ? "todo" : "done";
  await run("UPDATE setup_steps SET status = ?, done_at = ? WHERE id = ? AND user_id = ?", [next, next === "done" ? nowStamp() : null, id, s.uid]);
  done(back(f, "/plan"), next === "done" ? "Démarche cochée." : "Démarche remise à faire.");
}

/** Étape 4 : crée le plan à partir des valeurs validées (repères du secteur, modifiés ou non), sans doublon avec l'existant */
export async function finishOnboarding(f: FormData) {
  const s = await requireUser();
  const uid = s.uid;
  // Les lignes génériques créées à l'inscription sont remplacées par les valeurs choisies, tant qu'aucune saisie ne s'y rapporte
  await run(
    `UPDATE equipment SET archived = 1 WHERE user_id = ? AND name = 'Chambre froide'
     AND NOT EXISTS (SELECT 1 FROM readings r WHERE r.equipment_id = equipment.id)`,
    [uid],
  );
  await run(
    `UPDATE cleaning_plan SET archived = 1 WHERE user_id = ? AND zone IN ('Plans de travail et ustensiles', 'Sols')
     AND NOT EXISTS (SELECT 1 FROM cleanings c WHERE c.plan_id = cleaning_plan.id)`,
    [uid],
  );
  // Encadrés de l'étape 4 : champs aux noms répétés, dans l'ordre (un encadré retiré n'est plus envoyé)
  const col = (k: string) => f.getAll(k).map((v) => String(v).trim()).slice(0, 40);
  const dec = (v: string | undefined, d: number) => {
    const n = Number(String(v ?? "").replace(",", "."));
    return v !== undefined && v !== "" && Number.isFinite(n) ? n : d;
  };

  const eqMin = col("eq_min"), eqMax = col("eq_max"), eqDesc = col("eq_desc");
  for (const [i, name] of col("eq_name").entries()) {
    if (!name) continue;
    let min = dec(eqMin[i], 0);
    let max = dec(eqMax[i], 4);
    if (min > max) [min, max] = [max, min];
    if (!(await one("SELECT id FROM equipment WHERE user_id = ? AND name = ? AND archived = 0", [uid, name]))) {
      await run("INSERT INTO equipment (user_id, name, min_temp, max_temp, description) VALUES (?, ?, ?, ?, ?)", [uid, name, min, max, eqDesc[i] ?? ""]);
    }
  }
  const clFreq = col("cl_freq"), clDesc = col("cl_desc");
  for (const [i, zone] of col("cl_zone").entries()) {
    if (!zone) continue;
    const freq = (clFreq[i] ?? "") in FREQUENCES ? clFreq[i] : "semaine";
    if (!(await one("SELECT id FROM cleaning_plan WHERE user_id = ? AND zone = ? AND archived = 0", [uid, zone]))) {
      await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product, method) VALUES (?, ?, ?, ?, ?)", [uid, zone, freq, "", clDesc[i] ?? ""]);
    }
  }
  const inKind = col("in_kind"), inFreq = col("in_freq"), inTol = col("in_tol"), inDesc = col("in_desc");
  for (const [i, name] of col("in_name").entries()) {
    if (!name) continue;
    const kind = (inKind[i] ?? "") in INSTRUMENT_KINDS ? inKind[i] : "autre";
    const freq = inFreq[i] === "utilisation" ? "utilisation" : "mois";
    const tol = Math.abs(dec(inTol[i], 1)) || 1;
    if (!(await one("SELECT id FROM instruments WHERE user_id = ? AND name = ? AND archived = 0", [uid, name]))) {
      await run("INSERT INTO instruments (user_id, name, kind, tolerance, frequency, description) VALUES (?, ?, ?, ?, ?, ?)", [uid, name, kind, tol, freq, inDesc[i] ?? ""]);
    }
  }
  const anKind = col("an_kind"), anGerms = col("an_germs"), anEvery = col("an_every"), anDesc = col("an_desc");
  for (const [i, label] of col("an_label").entries()) {
    if (!label) continue;
    const every = [1, 2, 3, 6, 12].includes(Number(anEvery[i])) ? Number(anEvery[i]) : 1;
    if (!(await one("SELECT id FROM analysis_plan WHERE user_id = ? AND label = ? AND archived = 0", [uid, label]))) {
      await run("INSERT INTO analysis_plan (user_id, label, target_kind, germs, per_month, every_months, description) VALUES (?, ?, ?, ?, 1, ?, ?)", [
        uid, label, kindOf(anKind[i] ?? ""), anGerms[i] ?? "", every, anDesc[i] ?? "",
      ]);
    }
  }
  await run("UPDATE users SET onboarded = 1 WHERE id = ?", [uid]);
  done(txt(f, "next") === "recette" ? "/recettes/nouvelle?premiere=1" : "/", "Votre PMS est mis en place. Créez maintenant votre premier produit.");
}

/* ---------------- Équipe ---------------- */

export async function addTeamMember(f: FormData) {
  const s = await requireUser();
  const name = txt(f, "name");
  if (!name) go("/plan/equipe", { erreur: "Indiquez un prénom." });
  await run("INSERT INTO team_members (user_id, name, role) VALUES (?, ?, ?)", [s.uid, name, txt(f, "role")]);
  done("/plan/equipe", `${name} ajouté(e) à l'équipe.`);
}

export async function archiveTeamMember(f: FormData) {
  const s = await requireUser();
  await run("UPDATE team_members SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done("/plan/equipe", "Personne retirée de la liste (ses anciennes saisies gardent son nom).");
}

/* ---------------- Instruments et mesures de contrôle ---------------- */

export async function addInstrument(f: FormData) {
  const s = await requireUser();
  const name = txt(f, "name");
  const kind = txt(f, "kind") in INSTRUMENT_KINDS ? txt(f, "kind") : "thermometre";
  const tol = numOrNull(f, "tolerance");
  const ret = back(f, "/mesures");
  if (!name || tol === null || tol <= 0) go(ret, { erreur: "Nom et tolérance (supérieure à 0) obligatoires." });
  await run("INSERT INTO instruments (user_id, name, kind, tolerance, frequency, description) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid, name, kind, tol, kind === "phmetre" ? "utilisation" : "mois", txt(f, "description"),
  ]);
  done(ret, `Instrument « ${name} » ajouté.`);
}

export async function archiveInstrument(f: FormData) {
  const s = await requireUser();
  await run("UPDATE instruments SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/mesures"), "Instrument retiré de la liste.");
}

/** Contrôle d'un instrument : thermomètre = écart avec une sonde de référence ; pH-mètre = écart dans les tampons pH 7 et pH 4 */
export async function checkInstrument(f: FormData) {
  const s = await requireUser();
  const ins = await one<{ id: number; name: string; kind: string; tolerance: number }>(
    "SELECT id, name, kind, tolerance FROM instruments WHERE id = ? AND user_id = ? AND archived = 0",
    [Number(txt(f, "instrument_id")), s.uid],
  );
  if (!ins) go("/mesures", { erreur: "Instrument introuvable." });
  const i = ins!;
  let reference: number | null;
  let reading: number | null;
  let gap: number;
  if (i.kind === "phmetre") {
    const r7 = numOrNull(f, "read_7");
    const r4 = numOrNull(f, "read_4");
    if (r7 === null || r4 === null) go("/mesures", { erreur: "Saisissez la valeur lue dans chaque tampon (pH 7 et pH 4)." });
    gap = Math.max(Math.abs(r7! - 7), Math.abs(r4! - 4));
    reference = 7;
    reading = r7;
  } else {
    reference = numOrNull(f, "reference");
    reading = numOrNull(f, "reading");
    if (reference === null || reading === null) go("/mesures", { erreur: "Saisissez la valeur affichée et celle de la sonde de référence." });
    gap = Math.abs(reading! - reference!);
  }
  gap = Math.round(gap * 100) / 100;
  const ok = gap <= Number(i.tolerance);
  const author = txt(f, "author");
  await run(
    "INSERT INTO instrument_checks (user_id, instrument_id, reference, reading, gap, ok, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [s.uid, i.id, reference, reading, gap, ok ? 1 : 0, author, nowStamp()],
  );
  await run("UPDATE instruments SET status = ? WHERE id = ? AND user_id = ?", [ok ? "ok" : "a_regler", i.id, s.uid]);
  if (!ok) {
    await openNC({
      uid: s.uid,
      source: "instrument",
      description: `${i.name} : écart de ${String(gap).replace(".", ",")} (tolérance ± ${String(i.tolerance).replace(".", ",")}). Instrument à régler.`,
      author,
      category: "materiel",
      level: 1,
    });
  }
  done("/mesures", ok ? `${i.name} : juste (écart ${String(gap).replace(".", ",")}).` : `${i.name} : hors tolérance, noté « à régler », non-conformité ouverte.`);
}

/* ---------------- Plan d'analyses, prélèvements, résultats ---------------- */

export async function addAnalysisPlan(f: FormData) {
  const s = await requireUser();
  const label = txt(f, "label");
  const ret = back(f, "/plan/analyses");
  if (!label) go(ret, { erreur: "Nommez l'analyse prévue." });
  const n = Math.max(1, Math.min(31, Math.round(numOrNull(f, "per_month") ?? 1)));
  const every = [1, 2, 3, 6, 12].includes(Number(txt(f, "every_months"))) ? Number(txt(f, "every_months")) : 1;
  const kind = kindOf(txt(f, "target_kind"));
  // Analyse produit ou vérification de la DLC : rattachée à un produit, au choix
  const rec = kind === "surface" ? null : await one<{ id: number }>("SELECT id FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(txt(f, "recipe_id")), s.uid]);
  await run("INSERT INTO analysis_plan (user_id, label, target_kind, germs, per_month, lab, every_months, description, recipe_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
    s.uid, label, kind, txt(f, "germs"), n, txt(f, "lab"), every, txt(f, "description"), rec?.id ?? null,
  ]);
  done(ret, `« ${label} » ajoutée au plan. Ajoutez-lui ses prélèvements.`);
}

export async function archiveAnalysisPlan(f: FormData) {
  const s = await requireUser();
  await run("UPDATE analysis_plan SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/plan/analyses"), "Ligne retirée du plan d'analyses.");
}

/* ---------------- Prélèvements d'une analyse du plan ---------------- */

export async function addAnalysisPoint(f: FormData) {
  const s = await requireUser();
  const planId = Number(txt(f, "plan_id"));
  const label = txt(f, "label");
  const ret = back(f, "/plan/analyses");
  if (!(await one("SELECT id FROM analysis_plan WHERE id = ? AND user_id = ?", [planId, s.uid]))) go(ret, { erreur: "Analyse introuvable." });
  if (!label) go(ret, { erreur: "Nommez le prélèvement." });
  await run("INSERT INTO analysis_points (user_id, plan_id, label, description) VALUES (?, ?, ?, ?)", [s.uid, planId, label, txt(f, "description")]);
  done(ret, `Prélèvement « ${label} » ajouté.`);
}

export async function archiveAnalysisPoint(f: FormData) {
  const s = await requireUser();
  await run("UPDATE analysis_points SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/plan/analyses"), "Prélèvement retiré.");
}

/** Valide un prélèvement (fait ou non) ; le dernier fait passer l'analyse en « résultat attendu » */
export async function validateSamplePoint(f: FormData) {
  const s = await requireUser();
  const planId = Number(txt(f, "plan_id"));
  const page = `/analyses/prelevements/${planId}`;
  const plan = await planInfo(s.uid, planId);
  if (!plan) go("/", { erreur: "Analyse introuvable." });
  const p = plan!;
  const points = await planPoints(s.uid, p);
  const pointId = Number(txt(f, "point_id")) || null;
  const point = points.find((x) => x.id === pointId);
  if (!point) go(page, { erreur: "Prélèvement introuvable." });
  const fait = txt(f, "fait") !== "non";
  const comment = txt(f, "comment");
  if (!fait && !comment) go(page, { erreur: `${point!.label} : indiquez pourquoi il n'a pas été fait.` });
  // Analyse produit ou vérification de la DLC : le lot prélevé
  let batchId: number | null = null;
  if (p.target_kind !== "surface" && fait) {
    const b = await one<{ id: number }>(
      "SELECT id FROM batches WHERE id = ? AND user_id = ? AND cancelled_at IS NULL AND (? IS NULL OR recipe_id = ?)",
      [Number(txt(f, "batch_id")), s.uid, p.recipe_id, p.recipe_id],
    );
    if (!b) go(page, { erreur: `${point!.label} : choisissez le lot prélevé.` });
    batchId = b!.id;
  }

  let runIt = await openRun(s.uid, planId);
  if (!runIt) {
    const r = await run(
      "INSERT INTO samples (user_id, plan_id, target, germs, lab, sent_on, status, author, created_at) VALUES (?, ?, ?, ?, ?, ?, 'prelevement', ?, ?)",
      [s.uid, planId, p.label, p.germs, p.lab, today(), txt(f, "author"), nowStamp()],
    );
    runIt = await one<Run>("SELECT id, plan_id, target, germs, lab, sent_on, status, notes FROM samples WHERE id = ?", [Number(r.lastInsertRowid)]);
  }
  const rid = runIt!.id;
  const already = await runPoints(s.uid, rid);
  if (!isDone(point!, already)) {
    await run("INSERT INTO sample_points (user_id, sample_id, point_id, label, done, comment, author, created_at, batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
      s.uid, rid, pointId, point!.label, fait ? 1 : 0, comment, txt(f, "author"), nowStamp(), batchId,
    ]);
    if (batchId) await run("UPDATE samples SET batch_id = COALESCE(batch_id, ?) WHERE id = ? AND user_id = ?", [batchId, rid, s.uid]);
  }
  const doneNow = await runPoints(s.uid, rid);
  if (points.every((x) => isDone(x, doneNow))) {
    await run("UPDATE samples SET status = 'attente', sent_on = ? WHERE id = ? AND user_id = ?", [today(), rid, s.uid]);
    done("/", `« ${p.label} » : tous les prélèvements sont validés. Résultat de l'analyse attendu.`);
  }
  done(page, `Prélèvement « ${point!.label} » validé.`);
}

/** Étape 1 : le prélèvement (envoyé au laboratoire) */
export async function addSample(f: FormData) {
  const s = await requireUser();
  const planId = Number(txt(f, "plan_id")) || null;
  const plan = planId ? await one<{ germs: string; label: string; target_kind: string }>("SELECT germs, label, target_kind FROM analysis_plan WHERE id = ? AND user_id = ?", [planId, s.uid]) : null;
  // Analyse de surface : pas de lot
  const batchId = plan?.target_kind === "surface" ? null : Number(txt(f, "batch_id")) || null;
  let target = txt(f, "target");
  let germs = txt(f, "germs");
  if (batchId) {
    const b = await one<{ code: string }>("SELECT code FROM batches WHERE id = ? AND user_id = ?", [batchId, s.uid]);
    if (b && !target) target = b.code;
  }
  if (plan && !germs) germs = plan.germs;
  if (plan && !target) target = plan.label;
  if (!target) go("/analyses", { erreur: "Indiquez le produit ou la surface prélevé." });
  await run(
    "INSERT INTO samples (user_id, plan_id, batch_id, target, germs, lab, sent_on, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [s.uid, planId, batchId, target, germs, txt(f, "lab"), isoDate(txt(f, "sent_on"), today()), txt(f, "author"), nowStamp()],
  );
  done("/analyses", "Prélèvement noté. Il reste « en attente de résultat » jusqu'au retour du laboratoire.");
}

/** Étape 2 : le résultat du laboratoire, germe par germe (une analyse par germe). Non conforme → non-conformité. */
export async function addSampleResult(f: FormData) {
  const s = await requireUser();
  const sample = await one<{ id: number; target: string; batch_id: number | null; lab: string; sent_on: string; status: string }>(
    "SELECT id, target, batch_id, lab, sent_on, status FROM samples WHERE id = ? AND user_id = ? AND cancelled_at IS NULL",
    [Number(txt(f, "sample_id")), s.uid],
  );
  const ret = back(f, "/analyses");
  if (!sample) go(ret, { erreur: "Choisissez le prélèvement." });
  const sm = sample!;
  const germs = f.getAll("germ").map(String).filter(Boolean);
  if (germs.length === 0) go(ret, { erreur: "Indiquez au moins un germe analysé." });
  const batch = sm.batch_id ? await one<{ code: string }>("SELECT code FROM batches WHERE id = ? AND user_id = ?", [sm.batch_id, s.uid]) : null;
  const author = txt(f, "author");
  const bad: string[] = [];
  const lab = txt(f, "lab") || sm.lab;
  for (let k = 0; k < germs.length; k++) {
    const conform = txt(f, `conform_${k}`) !== "non";
    if (!conform) bad.push(germs[k]);
    await run(
      `INSERT INTO analyses (user_id, lab, sampled_on, target, batch_code, germ, result, conform, report_ref, author, created_at, sample_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.uid, lab, sm.sent_on, sm.target, batch?.code ?? "", germs[k], conform ? "Conforme" : "Non conforme", conform ? 1 : 0, txt(f, "report_ref"), author, nowStamp(), sm.id],
    );
  }
  await run("UPDATE samples SET status = 'rendu', notes = ? WHERE id = ? AND user_id = ?", [txt(f, "notes"), sm.id, s.uid]);
  if (bad.length) {
    await openNC({
      uid: s.uid,
      source: "analyse",
      description: `Analyse non conforme : ${bad.join(", ")} sur ${sm.target}.`,
      batchCodes: batch?.code ?? "",
      author,
      category: "analyse",
      level: 2,
    });
  }
  done(back(f, "/analyses"), bad.length ? "Résultat enregistré : non conforme, une non-conformité a été ouverte." : "Analyse validée : conforme.");
}

/* ---------------- Mouvements de stock d'un lot ---------------- */

export async function addMove(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/sortie");
  const kind = txt(f, "kind");
  if (!(kind in MOVE_KINDS)) go(ret, { erreur: "Type de mouvement inconnu." });
  const batch = await one<{ id: number; code: string }>("SELECT id, code FROM batches WHERE id = ? AND user_id = ? AND cancelled_at IS NULL", [
    Number(txt(f, "batch_id")), s.uid,
  ]);
  if (!batch) go(ret, { erreur: "Choisissez le lot." });
  const q = numOrNull(f, "quantity");
  if (q === null || q < 0 || (kind !== "inventaire" && q === 0)) go(ret, { erreur: "Indiquez une quantité (nombre d'unités)." });
  await run("INSERT INTO stock_moves (user_id, batch_id, kind, quantity, note, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    s.uid, batch!.id, kind, Math.round(q!), txt(f, "note"), txt(f, "author"), nowStamp(),
  ]);
  done(ret, `${MOVE_KINDS[kind].label} : ${Math.round(q!)} pour le lot ${batch!.code}.`);
}

export async function toggleBlock(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id"));
  const on = txt(f, "blocked") === "1";
  await run("UPDATE batches SET blocked = ? WHERE id = ? AND user_id = ?", [on ? 1 : 0, id, s.uid]);
  done(back(f, `/lots/${id}`), on ? "Lot bloqué : il n'est plus proposé à la vente." : "Lot débloqué.");
}

/** Statut du lot : en stock ou épuisé (il n'est alors plus proposé à la sortie) */
export async function setSoldOut(f: FormData) {
  const s = await requireUser();
  const id = Number(txt(f, "id"));
  const on = txt(f, "sold_out") === "1";
  await run("UPDATE batches SET sold_out = ? WHERE id = ? AND user_id = ?", [on ? 1 : 0, id, s.uid]);
  done(back(f, `/lots/${id}`), on ? "Lot passé en épuisé." : "Lot remis en stock.");
}

/* ---------------- Plans de maintenance, nuisibles, autres contrôles ---------------- */

export async function addControl(f: FormData) {
  const s = await requireUser();
  const kind = PLAN_KINDS.includes(txt(f, "kind") as PlanKind) ? (txt(f, "kind") as PlanKind) : "autre";
  const ret = back(f, "/plan");
  const label = txt(f, "label");
  if (!label) go(ret, { erreur: "Indiquez l'intitulé du contrôle." });
  const frequency = txt(f, "frequency") in CONTROL_FREQ ? txt(f, "frequency") : "mois";
  const nextOn = isoDate(txt(f, "next_on"), "");
  if (frequency === "date" && !nextOn) go(ret, { erreur: "Une seule fois : indiquez la date." });
  await run("INSERT INTO controls (user_id, kind, label, frequency, next_on, notes) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid, kind, label, frequency, nextOn, txt(f, "notes"),
  ]);
  done(ret, `« ${label} » ajouté au plan.`);
}

export async function archiveControl(f: FormData) {
  const s = await requireUser();
  await run("UPDATE controls SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done(back(f, "/plan"), "Contrôle retiré du plan (ses relevés restent dans le registre).");
}
