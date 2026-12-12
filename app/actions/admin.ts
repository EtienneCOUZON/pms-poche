"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { getDb, one, run, USER_TABLES } from "@/lib/db";
import { isOwner, requireAdmin } from "@/lib/auth";
import { go, txt } from "@/lib/form";

type U = { id: number; email: string; farm_name: string; is_admin: number };
const target = (id: number) => one<U>("SELECT id, email, farm_name, is_admin FROM users WHERE id = ?", [id]);

/** Réinitialisation manuelle : l'administrateur saisit un mot de passe provisoire et le transmet au producteur. */
export async function adminResetPassword(f: FormData) {
  await requireAdmin();
  const id = Number(txt(f, "id"));
  const pass = txt(f, "password");
  if (pass.length < 8) go("/admin", { erreur: "Mot de passe provisoire : 8 caractères minimum." });
  const u = await target(id);
  if (!u) go("/admin", { erreur: "Compte introuvable." });
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(pass, 10), id]);
  go("/admin", { ok: `Mot de passe de ${u!.email} réinitialisé. Transmettez-le au producteur et demandez-lui de le changer dans sa fiche atelier.` });
}

/** Nommer ou retirer un administrateur. Les administrateurs permanents ne changent pas ; on ne se retire pas soi-même ses droits. */
export async function setAdmin(f: FormData) {
  const me = await requireAdmin();
  const u = await target(Number(txt(f, "id")));
  if (!u) go("/admin", { erreur: "Compte introuvable." });
  const on = txt(f, "on") === "1";
  if (isOwner(u!.email)) go("/admin", { erreur: `${u!.email} est administrateur permanent.` });
  if (!on && u!.id === me.uid) go("/admin", { erreur: "Vous ne pouvez pas retirer vos propres droits d'administrateur." });
  await run("UPDATE users SET is_admin = ? WHERE id = ?", [on ? 1 : 0, u!.id]);
  revalidatePath("/", "layout");
  go("/admin", { ok: on ? `${u!.email} est maintenant administrateur.` : `${u!.email} n'est plus administrateur.` });
}

/** Suppression définitive d'un compte et de toutes ses données (confirmation : retaper l'e-mail du compte). */
export async function deleteUser(f: FormData) {
  const me = await requireAdmin();
  const u = await target(Number(txt(f, "id")));
  if (!u) go("/admin", { erreur: "Compte introuvable." });
  if (u!.id === me.uid) go("/admin", { erreur: "Vous ne pouvez pas supprimer votre propre compte." });
  if (isOwner(u!.email)) go("/admin", { erreur: `${u!.email} est administrateur permanent : il ne peut pas être supprimé.` });
  if (txt(f, "confirm").toLowerCase() !== u!.email.toLowerCase()) {
    go("/admin", { erreur: `Suppression annulée : retapez exactement l'e-mail du compte (${u!.email}) pour confirmer.` });
  }
  const db = await getDb();
  await db.batch(
    [
      ...USER_TABLES.map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, args: [u!.id] })),
      { sql: "DELETE FROM users WHERE id = ?", args: [u!.id] },
    ],
    "write",
  );
  revalidatePath("/", "layout");
  go("/admin", { ok: `Compte « ${u!.farm_name} » (${u!.email}) supprimé avec toutes ses données.` });
}
