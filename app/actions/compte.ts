"use server";

import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { addToBrevo } from "@/lib/brevo";
import { revalidatePath } from "next/cache";
import { one, run } from "@/lib/db";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { nowStamp } from "@/lib/dates";
import { go, txt } from "@/lib/form";
import { FILIERES, STATUTS } from "@/lib/ref";
import { button, esc, sendMail } from "@/lib/mail";
import { origin } from "@/lib/url";

/** Numéro lisible : 06 12 34 56 78 pour la France, sinon tel quel. Renvoie "" si le numéro ne tient pas debout. */
function cleanPhone(raw: string) {
  const d = raw.replace(/[^\d+]/g, "");
  const digits = d.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return "";
  if (/^0\d{9}$/.test(d)) return d.replace(/(\d{2})(?=\d)/g, "$1 ");
  if (/^\+33\d{9}$/.test(d)) return ("0" + d.slice(3)).replace(/(\d{2})(?=\d)/g, "$1 ");
  return d;
}

export async function register(f: FormData) {
  const email = txt(f, "email").toLowerCase();
  const password = txt(f, "password");
  const farm = txt(f, "farm");
  const phone = cleanPhone(txt(f, "phone"));
  if (!email.includes("@") || password.length < 8 || !farm) {
    go("/connexion?creer=1", { erreur: "Renseignez la ferme, un e-mail valide et un mot de passe d'au moins 8 caractères." });
  }
  if (!phone) go("/connexion?creer=1", { erreur: "Indiquez un numéro de téléphone valide (ex. 06 12 34 56 78)." });
  if (!f.get("cgu")) go("/connexion?creer=1", { erreur: "Merci d'accepter les conditions générales d'utilisation et la newsletter." });
  if (await one("SELECT id FROM users WHERE email = ?", [email])) {
    go("/connexion", { erreur: "Un compte existe déjà avec cet e-mail : connectez-vous." });
  }
  const hash = await bcrypt.hash(password, 10);
  // Une seule case : l'acceptation des CGU vaut aussi acceptation de la newsletter (désinscription par le lien de chaque e-mail)
  const newsletter = 1;
  const now = nowStamp();
  const res = await run(
    "INSERT INTO users (email, password_hash, farm_name, phone, newsletter, newsletter_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [email, hash, farm, phone, newsletter, now, now],
  );
  const uid = Number(res.lastInsertRowid);
  // Nouveau compte : les trois questions de démarrage (/demarrage) préparent le plan
  await run("UPDATE users SET onboarded = 0 WHERE id = ?", [uid]);
  // Pour démarrer tout de suite : une enceinte et deux nettoyages quotidiens
  await run("INSERT INTO equipment (user_id, name, min_temp, max_temp) VALUES (?, 'Chambre froide', 0, 4)", [uid]);
  await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product) VALUES (?, 'Plans de travail et ustensiles', 'jour', '')", [uid]);
  await run("INSERT INTO cleaning_plan (user_id, zone, frequency, product) VALUES (?, 'Sols', 'jour', '')", [uid]);
  await createSession({ uid, farm, email });
  const site = await origin();
  const total = await one<{ n: number }>("SELECT COUNT(*) AS n FROM users");
  const notifyTo = process.env.NOTIFY_EMAIL || process.env.SMTP_USER || "contact@ecla-etudes.com";
  // Les deux e-mails partent en même temps que l'ajout à la liste Brevo « user_PMS_app »
  await Promise.all([
  addToBrevo({ email, farm, phone, date: now }),
  sendMail(
    notifyTo,
    `Nouvelle inscription Mon PMS : ${farm}`,
    "Nouvelle inscription sur Mon PMS",
    `<table style="border-collapse:collapse;font-size:14px">
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">Ferme</td><td><b>${esc(farm)}</b></td></tr>
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">E-mail</td><td><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">Téléphone</td><td><a href="tel:${esc(phone.replace(/\s/g, ""))}"><b>${esc(phone)}</b></a></td></tr>
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">Date</td><td>${esc(now)}</td></tr>
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">Newsletter</td><td>${newsletter ? "oui" : "refusée"}</td></tr>
       <tr><td style="padding:4px 12px 4px 0;color:#5d6762">Inscrits au total</td><td>${total?.n ?? "?"}</td></tr>
     </table>
     ${button(`${site}/admin`, "Voir l'administration")}`,
    `Nouvelle inscription Mon PMS : ${farm} (${email}, ${phone}), le ${now}. Newsletter : ${newsletter ? "oui" : "refusée"}. Inscrits au total : ${total?.n ?? "?"}.`,
  ),
  sendMail(
    email,
    "Bienvenue sur Mon PMS (Ecla Études)",
    `Bienvenue, ${esc(farm)}`,
    `<p>Votre compte « Mon PMS » est créé. Pour bien démarrer :</p>
     <ol><li>complétez votre fiche atelier (adresse, statut sanitaire) ;</li>
     <li>créez vos recettes et leurs points à surveiller ;</li>
     <li>notez vos températures et nettoyages depuis l'écran « Aujourd'hui ».</li></ol>
     ${button(site, "Ouvrir Mon PMS")}
     <p style="font-size:13px;color:#5d6762">Astuce : sur votre téléphone, ajoutez l'appli à l'écran d'accueil pour l'ouvrir en un geste.</p>
     ${newsletter ? `<p style="font-size:12px;color:#5d6762">Vous recevrez aussi nos conseils par e-mail (normes, contrôles DDPP, astuces PMS). Désinscription à tout moment depuis chaque e-mail.</p>` : ""}`,
    `Votre compte Mon PMS est créé. Ouvrez l'appli : ${site}`,
  ),
  ]);
  redirect("/demarrage");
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
  const phone = cleanPhone(txt(f, "phone"));
  if (txt(f, "phone") && !phone) go("/atelier", { erreur: "Numéro de téléphone invalide (ex. 06 12 34 56 78)." });
  await run("UPDATE users SET farm_name = ?, phone = ?, address = ?, filieres = ?, statut = ?, agrement = ?, responsable = ?, description = ? WHERE id = ?", [
    farm,
    phone,
    txt(f, "address"),
    filieres,
    statut,
    agrement,
    txt(f, "responsable"),
    txt(f, "description").slice(0, 140),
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
  go("/atelier", { ok: on ? "Vous recevrez nos conseils par e-mail." : "Vous ne recevrez plus nos conseils par e-mail." });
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

/* ---------- Mot de passe oublié ---------- */

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function requestReset(f: FormData) {
  const email = txt(f, "email").toLowerCase();
  const u = await one<{ id: number; farm_name: string }>("SELECT id, farm_name FROM users WHERE email = ?", [email]);
  if (u) {
    const token = randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await run("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)", [u.id, hashToken(token), expires]);
    const link = `${await origin()}/reinitialiser?token=${token}`;
    await sendMail(
      email,
      "Mon PMS – réinitialiser votre mot de passe",
      "Réinitialiser votre mot de passe",
      `<p>Bonjour ${esc(u.farm_name)},</p><p>Vous avez demandé à changer le mot de passe de votre compte Mon PMS. Ce lien est valable 1 heure :</p>
       ${button(link, "Choisir un nouveau mot de passe")}
       <p style="font-size:13px;color:#5d6762">Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail : votre mot de passe reste inchangé.</p>`,
      `Pour choisir un nouveau mot de passe (lien valable 1 heure) : ${link}`,
    );
  }
  // Même réponse que le compte existe ou non, pour ne pas révéler les adresses inscrites
  go("/mot-de-passe-oublie", { ok: "Si un compte existe avec cette adresse, un e-mail vient d'être envoyé. Pensez à regarder dans les indésirables." });
}

export async function resetPassword(f: FormData) {
  const token = txt(f, "token");
  const pass = txt(f, "password");
  const back = `/reinitialiser?token=${encodeURIComponent(token)}`;
  if (pass.length < 8) go(back, { erreur: "Le mot de passe doit faire au moins 8 caractères." });
  const r = await one<{ id: number; user_id: number; expires_at: string; used_at: string | null }>(
    "SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?",
    [hashToken(token)],
  );
  if (!r || r.used_at || r.expires_at < new Date().toISOString()) {
    go("/mot-de-passe-oublie", { erreur: "Ce lien n'est plus valable. Demandez-en un nouveau." });
  }
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(pass, 10), r!.user_id]);
  await run("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL", [new Date().toISOString(), r!.user_id]);
  go("/connexion", { ok: "Mot de passe changé. Vous pouvez vous connecter." });
}
