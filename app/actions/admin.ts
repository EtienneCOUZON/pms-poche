"use server";

import bcrypt from "bcryptjs";
import { one, run } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { go, txt } from "@/lib/form";

/** Réinitialisation manuelle : l'administrateur saisit un mot de passe provisoire et le transmet au producteur. */
export async function adminResetPassword(f: FormData) {
  await requireAdmin();
  const id = Number(txt(f, "id"));
  const pass = txt(f, "password");
  if (pass.length < 8) go("/admin", { erreur: "Mot de passe provisoire : 8 caractères minimum." });
  const u = await one<{ email: string }>("SELECT email FROM users WHERE id = ?", [id]);
  if (!u) go("/admin", { erreur: "Compte introuvable." });
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(pass, 10), id]);
  go("/admin", { ok: `Mot de passe de ${u!.email} réinitialisé. Transmettez-le au producteur et demandez-lui de le changer dans sa fiche atelier.` });
}
