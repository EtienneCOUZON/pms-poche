"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, run } from "@/lib/db";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { nowStamp } from "@/lib/dates";
import { go, txt } from "@/lib/form";
import { FILIERES, STATUTS } from "@/lib/ref";

export async function register(f: FormData) {
  const email = txt(f, "email").toLowerCase();
  const password = txt(f, "password");
  const farm = txt(f, "farm");
  if (!email.includes("@") || password.length < 8 || !farm) {
    go("/connexion?creer=1", { erreur: "Renseignez la ferme, un e-mail valide et un mot de passe d'au moins 8 caractères." });
  }
  if (!f.get("cgu")) go("/connexion?creer=1", { erreur: "Merci d'accepter les conditions générales d'utilisation." });
  if (await one("SELECT id FROM users WHERE email = ?", [email])) {
    go("/connexion", { erreur: "Un compte existe déjà avec cet e-mail : connectez-vous." });
  }
  const hash = await bcrypt.hash(password, 10);
  const newsletter = f.get("no_newsletter") ? 0 : 1;
  const now = nowStamp();
  const res = await run(
    "INSERT INTO users (email, password_hash, farm_name, newsletter, newsletter_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [email, hash, farm, newsletter, now, now],
  );
  const uid = Number(res.lastInsertRowid);
  // Pour démarrer tout de suite : une enceinte et deux nettoyages quotidiens
  await run("INSERT INTO equipment (user_id, name, min_temp, max_temp) VALUES (?, 'Chambre froide', 0, 4)", [uid]);
  await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product) VALUES (?, 'Plans de travail et ustensiles', 'jour', '')", [uid]);
  await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product) VALUES (?, 'Sols', 'jour', '')", [uid]);
  await createSession({ uid, farm, email });
  go("/atelier", { ok: "Compte créé. Complétez votre fiche atelier : elle sert aux étiquettes et au registre." });
}

export async function login(f: FormData) {
  const email = txt(f, "email").toLowerCase();
  const u = await one<{ id: number; password_hash: string; farm_name: string }>(
    "SELECT id, password_hash, farm_name FROM users WHERE email = ?",
    [email],
  );
  if (!u || !(await bcrypt.compare(txt(f, "password"), u.password_hash))) {
    go("/connexion", { erreur: "E-mail ou mot de passe incorrect." });
  }
  await createSession({ uid: Number(u!.id), farm: u!.farm_name, email });
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/connexion");
}

export async function saveAtelier(f: FormData) {
  const s = await requireUser();
  const farm = txt(f, "farm") || s.farm;
  const statut = txt(f, "statut") in STATUTS ? txt(f, "statut") : "remise_directe";
  const filieres = f
    .getAll("filieres")
    .map(String)
    .filter((x) => x in FILIERES)
    .join(",");
  const agrement = statut === "agree" ? txt(f, "agrement") : "";
  if (statut === "agree" && !agrement) go("/atelier", { erreur: "Indiquez le numéro d'agrément (ex. 46.042.001)." });
  await run("UPDATE users SET farm_name = ?, address = ?, filieres = ?, statut = ?, agrement = ?, responsable = ? WHERE id = ?", [
    farm,
    txt(f, "address"),
    filieres,
    statut,
    agrement,
    txt(f, "responsable"),
    s.uid,
  ]);
  await createSession({ ...s, farm });
  revalidatePath("/", "layout");
  go("/atelier", { ok: "Fiche atelier enregistrée." });
}

export async function saveNewsletter(f: FormData) {
  const s = await requireUser();
  const on = f.get("newsletter") ? 1 : 0;
  await run("UPDATE users SET newsletter = ?, newsletter_at = ? WHERE id = ?", [on, nowStamp(), s.uid]);
  go("/atelier", { ok: on ? "Vous recevrez la newsletter." : "Vous ne recevrez plus la newsletter." });
}

export async function changePassword(f: FormData) {
  const s = await requireUser();
  const u = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [s.uid]);
  if (!u || !(await bcrypt.compare(txt(f, "current"), u.password_hash))) {
    go("/atelier", { erreur: "Mot de passe actuel incorrect." });
  }
  const next = txt(f, "next");
  if (next.length < 8) go("/atelier", { erreur: "Le nouveau mot de passe doit faire au moins 8 caractères." });
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(next, 10), s.uid]);
  go("/atelier", { ok: "Mot de passe modifié." });
}
