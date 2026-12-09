import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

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

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { uid: Number(payload.sub), farm: String(payload.farm), email: String(payload.email) };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/connexion");
  return s;
}

/** Administrateurs : e-mails listés dans ADMIN_EMAILS (séparés par des virgules). */
export function isAdmin(email: string) {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function requireAdmin(): Promise<Session> {
  const s = await requireUser();
  if (!isAdmin(s.email)) redirect("/");
  return s;
}
