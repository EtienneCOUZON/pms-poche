"use server";

import { revalidatePath } from "next/cache";
import { all, one, run } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { nowStamp, today } from "@/lib/dates";
import { back, go, isoDate, numOrNull, txt } from "@/lib/form";
import { openNC } from "@/lib/nc";
import { FILIERES, INSTRUMENT_KINDS, MOVE_KINDS, SELLS_TO, TEAM_SIZES, VOLUMES } from "@/lib/ref";
import { getProfile, suggestMode, suggestStatut } from "@/lib/profile";

// Actions de l'évolution « maquette v2 » : démarrage, plan, instruments, prélèvements, mouvements de stock.
// Mêmes règles que saisies.ts : date, heure et auteur automatiques, jamais de suppression (annulation avec motif).

const done = (path: string, ok: string): never => {
  revalidatePath("/", "layout");
  go(path, { ok });
};

/* ---------------- Démarrage (3 étapes) ---------------- */

export async function saveFilieres(f: FormData) {
  const s = await requireUser();
  const list = f.getAll("filieres").map(String).filter((k) => k in FILIERES);
  if (list.length === 0) go("/demarrage?etape=1", { erreur: "Choisissez au moins une activité." });
  await run("UPDATE users SET filieres = ? WHERE id = ?", [list.join(","), s.uid]);
  go("/demarrage?etape=2");
}

export async function saveActivite(f: FormData) {
  const s = await requireUser();
  const sells = txt(f, "sells_to");
  const team = txt(f, "team_size");
  const volume = txt(f, "volume");
  if (!(sells in SELLS_TO) || !(team in TEAM_SIZES)) go("/demarrage?etape=2", { erreur: "Répondez aux deux premières questions." });
  const vol = volume in VOLUMES ? volume : "";
  // Le statut proposé n'écrase pas un statut déjà confirmé dans la fiche atelier (agrément saisi)
  const cur = await one<{ statut: string; agrement: string }>("SELECT statut, agrement FROM users WHERE id = ?", [s.uid]);
  const statut = cur?.agrement ? cur.statut : suggestStatut(sells);
  await run("UPDATE users SET sells_to = ?, team_size = ?, volume = ?, statut = ? WHERE id = ?", [sells, team, vol, statut, s.uid]);
  go("/demarrage?etape=3");
}

type Template = {
  equipment: [string, number, number][];
  cleaning: [string, string, string, string][]; // zone, fréquence, produit, méthode
  instruments: [string, string, number, string][]; // nom, type, tolérance, fréquence
  analysis: [string, string, string, number][]; // libellé, cible, germes, par mois
};

const TEMPLATES: Record<string, Template> = {
  lait: {
    equipment: [["Chambre froide produits finis", 0, 4], ["Frigo lait de traite", 0, 4]],
    cleaning: [
      ["Tables et matériel de moulage", "fabrication", "Détergent-désinfectant", "15 min, rinçage"],
      ["Sols et siphons", "jour", "Détergent chloré", "Brosse, raclette"],
      ["Lave-mains et poignées", "jour", "Détergent-désinfectant", "Essuyage"],
      ["Murs jusqu'à 2 m", "semaine", "Détergent-désinfectant", "Rinçage"],
      ["Chambre froide : sol et étagères", "semaine", "Détergent-désinfectant", ""],
      ["Évaporateurs des chambres froides", "mois", "", "Démontage des grilles, nettoyage"],
    ],
    instruments: [["pH-mètre", "phmetre", 0.1, "utilisation"]],
    analysis: [["Analyse mensuelle", "produit", "Listeria, E. coli, staphylocoques", 1]],
  },
  viande: {
    equipment: [["Chambre froide viande", 0, 4], ["Congélateur", -30, -18]],
    cleaning: [
      ["Tables de découpe et matériel", "fabrication", "Détergent-désinfectant", "Rinçage"],
      ["Sols et siphons", "jour", "Détergent chloré", "Brosse, raclette"],
      ["Lave-mains et poignées", "jour", "Détergent-désinfectant", "Essuyage"],
      ["Murs jusqu'à 2 m", "semaine", "Détergent-désinfectant", "Rinçage"],
      ["Chambre froide : sol et étagères", "semaine", "Détergent-désinfectant", ""],
      ["Plafonds et luminaires", "mois", "Détergent", "Essuyage"],
    ],
    instruments: [["Sonde de cuisson", "thermometre", 1, "mois"]],
    analysis: [["Analyse mensuelle", "produit", "Listeria, Salmonella", 1]],
  },
};
const DEFAULT_TEMPLATE: Template = {
  equipment: [["Chambre froide", 0, 4]],
  cleaning: [
    ["Plans de travail et matériel", "fabrication", "Détergent-désinfectant", "Rinçage"],
    ["Sols", "jour", "Détergent", ""],
    ["Lave-mains et poignées", "jour", "Détergent-désinfectant", "Essuyage"],
    ["Murs et plafonds", "mois", "Détergent", ""],
  ],
  instruments: [],
  analysis: [["Analyse mensuelle", "produit", "", 1]],
};

/** Crée les modèles de départ selon la filière, sans doublon avec ce qui existe déjà */
async function seedTemplates(uid: number, filieres: string[]) {
  const t = TEMPLATES[filieres[0] ?? ""] ?? DEFAULT_TEMPLATE;
  // Les lignes génériques créées à l'inscription sont remplacées par les modèles, tant qu'aucune saisie ne s'y rapporte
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
  for (const [name, min, max] of t.equipment) {
    if (!(await one("SELECT id FROM equipment WHERE user_id = ? AND name = ?", [uid, name]))) {
      await run("INSERT INTO equipment (user_id, name, min_temp, max_temp) VALUES (?, ?, ?, ?)", [uid, name, min, max]);
    }
  }
  for (const [zone, freq, product, method] of t.cleaning) {
    if (!(await one("SELECT id FROM cleaning_plan WHERE user_id = ? AND zone = ?", [uid, zone]))) {
      await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product, method) VALUES (?, ?, ?, ?, ?)", [uid, zone, freq, product, method]);
    }
  }
  // Un thermomètre par enceinte froide, à comparer chaque mois à une sonde de référence
  const eqs = await all<{ id: number; name: string }>("SELECT id, name FROM equipment WHERE user_id = ? AND archived = 0", [uid]);
  for (const e of eqs) {
    const name = `Thermomètre ${e.name.charAt(0).toLowerCase()}${e.name.slice(1)}`;
    if (!(await one("SELECT id FROM instruments WHERE user_id = ? AND equipment_id = ?", [uid, e.id]))) {
      await run("INSERT INTO instruments (user_id, name, kind, tolerance, frequency, equipment_id) VALUES (?, ?, 'thermometre', 1, 'mois', ?)", [uid, name, e.id]);
    }
  }
  for (const [name, kind, tol, freq] of t.instruments) {
    if (!(await one("SELECT id FROM instruments WHERE user_id = ? AND name = ?", [uid, name]))) {
      await run("INSERT INTO instruments (user_id, name, kind, tolerance, frequency) VALUES (?, ?, ?, ?, ?)", [uid, name, kind, tol, freq]);
    }
  }
  for (const [label, kind, germs, n] of t.analysis) {
    if (!(await one("SELECT id FROM analysis_plan WHERE user_id = ? AND label = ?", [uid, label]))) {
      await run("INSERT INTO analysis_plan (user_id, label, target_kind, germs, per_month) VALUES (?, ?, ?, ?, ?)", [uid, label, kind, germs, n]);
    }
  }
}

export async function finishOnboarding(f: FormData) {
  const s = await requireUser();
  const p = await getProfile(s.uid);
  const mode = txt(f, "mode") === "complet" ? "complet" : txt(f, "mode") === "simplifie" ? "simplifie" : suggestMode(p.statut, p.teamSize, p.volume);
  await seedTemplates(s.uid, p.filieres);
  await run("UPDATE users SET onboarded = 1, mode = ? WHERE id = ?", [mode, s.uid]);
  done(txt(f, "next") === "recette" ? "/recettes" : "/", "Votre plan est prêt. Vous pouvez tout ajuster dans « Mon plan ».");
}

export async function setMode(f: FormData) {
  const s = await requireUser();
  const mode = txt(f, "mode") === "complet" ? "complet" : "simplifie";
  await run("UPDATE users SET mode = ? WHERE id = ?", [mode, s.uid]);
  done(back(f, "/plan"), mode === "complet" ? "Mode complet activé." : "Mode simplifié activé.");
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
  if (!name || tol === null || tol <= 0) go("/mesures", { erreur: "Nom et tolérance (supérieure à 0) obligatoires." });
  await run("INSERT INTO instruments (user_id, name, kind, tolerance, frequency) VALUES (?, ?, ?, ?, ?)", [
    s.uid, name, kind, tol, kind === "phmetre" ? "utilisation" : "mois",
  ]);
  done("/mesures", `Instrument « ${name} » ajouté.`);
}

export async function archiveInstrument(f: FormData) {
  const s = await requireUser();
  await run("UPDATE instruments SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done("/mesures", "Instrument retiré de la liste.");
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
  if (!label) go("/analyses", { erreur: "Nommez l'analyse prévue." });
  const n = Math.max(1, Math.min(31, Math.round(numOrNull(f, "per_month") ?? 1)));
  await run("INSERT INTO analysis_plan (user_id, label, target_kind, germs, per_month, lab) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid, label, txt(f, "target_kind") === "surface" ? "surface" : "produit", txt(f, "germs"), n, txt(f, "lab"),
  ]);
  done("/analyses", `« ${label} » ajoutée au plan d'analyses.`);
}

export async function archiveAnalysisPlan(f: FormData) {
  const s = await requireUser();
  await run("UPDATE analysis_plan SET archived = 1 WHERE id = ? AND user_id = ?", [Number(txt(f, "id")), s.uid]);
  done("/analyses", "Ligne retirée du plan d'analyses.");
}

/** Étape 1 : le prélèvement (envoyé au laboratoire) */
export async function addSample(f: FormData) {
  const s = await requireUser();
  const planId = Number(txt(f, "plan_id")) || null;
  const batchId = Number(txt(f, "batch_id")) || null;
  let target = txt(f, "target");
  let germs = txt(f, "germs");
  if (batchId) {
    const b = await one<{ code: string }>("SELECT code FROM batches WHERE id = ? AND user_id = ?", [batchId, s.uid]);
    if (b && !target) target = b.code;
  }
  if (planId) {
    const p = await one<{ germs: string; label: string }>("SELECT germs, label FROM analysis_plan WHERE id = ? AND user_id = ?", [planId, s.uid]);
    if (p && !germs) germs = p.germs;
    if (p && !target) target = p.label;
  }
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
  if (!sample) go("/analyses", { erreur: "Choisissez le prélèvement." });
  const sm = sample!;
  const germs = f.getAll("germ").map(String).filter(Boolean);
  if (germs.length === 0) go("/analyses", { erreur: "Indiquez au moins un germe analysé." });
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
  await run("UPDATE samples SET status = 'rendu' WHERE id = ? AND user_id = ?", [sm.id, s.uid]);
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
  done("/analyses", bad.length ? "Résultat enregistré : non conforme, une non-conformité a été ouverte." : "Résultat enregistré : conforme.");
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
