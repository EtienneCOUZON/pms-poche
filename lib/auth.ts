import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { one } from "@/lib/db";

const COOKIE = "pms_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET manquant : ajoutez-le dans les variables d'environnement Vercel.");
  }
  return new TextEncoder().encode(s || "cle-de-developpement-a-ne-pas-utiliser-en-production");
}

export type Session = { uid: number; farm: string; email: string };

export async function createSession(s: Session) {
  const token = await new SignJWT({ farm: s.farm, email: s.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(s.uid))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Session en cours. Un compte supprimé par un administrateur n'a plus de session, même si son cookie est encore valide. */
export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  let s: Session;
  try {
    const { payload } = await jwtVerify(token, secret());
    s = { uid: Number(payload.sub), farm: String(payload.farm), email: String(payload.email) };
  } catch {
    return null;
  }
  return (await one("SELECT id FROM users WHERE id = ?", [s.uid])) ? s : null;
});

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/connexion");
  return s;
}

/** Administrateurs permanents : toujours admin, ne peuvent être ni rétrogradés ni supprimés depuis l'espace Admin */
export const OWNERS = ["remi.lagorce@outlook.fr"];

export function isOwner(email: string) {
  const e = email.trim().toLowerCase();
  const env = (process.env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return OWNERS.includes(e) || env.includes(e);
}

/** Administrateur : administrateur permanent, ou nommé depuis l'espace Admin (users.is_admin) */
export const isAdmin = cache(async (s: Session | null): Promise<boolean> => {
  if (!s) return false;
  if (isOwner(s.email)) return true;
  const r = await one<{ is_admin: number }>("SELECT is_admin FROM users WHERE id = ?", [s.uid]);
  return Number(r?.is_admin ?? 0) === 1;
});

export async function requireAdmin(): Promise<Session> {
  const s = await requireUser();
  if (!(await isAdmin(s))) redirect("/");
  return s;
}
