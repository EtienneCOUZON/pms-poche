import { redirect } from "next/navigation";

export const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Nombre au format français ("3,4") ou null si vide */
export const numOrNull = (f: FormData, k: string): number | null => {
  const v = txt(f, k).replace(",", ".").replace("−", "-");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const isoDate = (v: string, fallback: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);

/** Redirige avec un message (affiché par <Flash />). Ne revient jamais. */
export function go(path: string, msg?: { erreur?: string; ok?: string }): never {
  const q = new URLSearchParams();
  if (msg?.erreur) q.set("erreur", msg.erreur);
  if (msg?.ok) q.set("ok", msg.ok);
  const s = q.toString();
  redirect(s ? `${path}${path.includes("?") ? "&" : "?"}${s}` : path);
}

/** Chemin de retour sûr (uniquement interne à l'appli) */
export const back = (f: FormData, fallback: string) => {
  const r = txt(f, "back");
  return r.startsWith("/") && !r.startsWith("//") ? r : fallback;
};
