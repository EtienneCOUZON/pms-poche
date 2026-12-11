// Toutes les dates sont enregistrées à l'heure de Paris, au format texte (tri simple en SQL).
const TZ = "Europe/Paris";

function parts(d: Date) {
  const f = new Intl.DateTimeFormat("fr-FR", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour === "24" ? "00" : p.hour, min: p.minute };
}

/** "2026-12-09" */
export function today(): string {
  const p = parts(new Date());
  return `${p.y}-${p.m}-${p.d}`;
}

/** "2026-12-09 14:32" */
export function nowStamp(): string {
  const p = parts(new Date());
  return `${p.y}-${p.m}-${p.d} ${p.h}:${p.min}`;
}

/** Horodatage d'une saisie faite hors ligne (heure du téléphone, en ms). Refusé s'il est dans le futur ou trop ancien : on garde alors l'heure du serveur. */
export function stampAt(ms: unknown, maxDays = 7): string {
  const n = Number(ms);
  const now = Date.now();
  if (!Number.isFinite(n) || n > now + 5 * 60000 || n < now - maxDays * 86400000) return nowStamp();
  const p = parts(new Date(n));
  return `${p.y}-${p.m}-${p.d} ${p.h}:${p.min}`;
}

/** Ajoute n jours à une date "AAAA-MM-JJ" */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** "2026-12-09" ou "2026-12-09 14:32" → "09/12/2026" ou "09/12/2026 14:32" */
export function fr(iso: string | null | undefined): string {
  if (!iso) return "";
  const [date, time] = iso.split(" ");
  const [y, m, d] = date.split("-");
  return time ? `${d}/${m}/${y} ${time}` : `${d}/${m}/${y}`;
}

/** "2026-12-09" → "261209" pour les numéros de lot */
export function compact(iso: string): string {
  return iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10);
}

/** 3.4 → "3,4" (affichage à la française) */
export function num(v: number | string | null | undefined): string {
  return v === null || v === undefined ? "" : String(v).replace(".", ",");
}

/** Lundi de la semaine d'une date "AAAA-MM-JJ" */
export function weekStart(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = (dt.getUTCDay() + 6) % 7; // 0 = lundi
  return addDays(iso, -day);
}
