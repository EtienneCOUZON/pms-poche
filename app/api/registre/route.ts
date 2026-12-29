import { getSession } from "@/lib/auth";
import { addDays, fr, today } from "@/lib/dates";
import { registre, TYPES, type TypeKey } from "@/lib/registre";
import { pausesBetween, pauseText } from "@/lib/inactivite";

const iso = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
/** Cellule CSV : entre guillemets si besoin (séparateur « ; » pour Excel en français) */
const cell = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Téléchargement du registre des relevés (mêmes filtres que l'écran), en tableau CSV lisible par Excel */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return new Response("Session expirée : reconnectez-vous.", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const d = today();
  let from = iso(sp.get("du")) ?? addDays(d, -6);
  let to = iso(sp.get("au")) ?? d;
  if (from > to) [from, to] = [to, from];
  const t = sp.get("type") ?? "";
  const type = t in TYPES ? (t as TypeKey) : "";

  const rows = (await registre(s.uid, from, to)).filter((r) => !type || r.type === type);
  const pauses = await pausesBetween(s.uid, from, to);
  const lines = [
    ["Date", "Heure", "Type", "Relevé", "Résultat", "Conforme", "Fait par", "Détail", "Annulé"],
    ...rows.map((r) => [
      fr(r.ts.slice(0, 10)),
      r.ts.slice(11, 16),
      TYPES[r.type],
      r.name,
      r.value,
      r.cancelled_at ? "" : r.ok ? "Oui" : "Non",
      r.author,
      r.detail,
      r.cancelled_at ? `Annulé le ${fr(r.cancelled_at.slice(0, 10))}${r.cancel_reason ? ` : ${r.cancel_reason}` : ""}` : "",
    ]),
    // Périodes sans activité : expliquent les jours sans relevé
    ...pauses.map((p) => [fr(p.start_on), "", "Sans activité", `Jusqu'au ${fr(p.end_on)}`, p.reason, "", p.author, pauseText(p), ""]),
  ];
  // BOM : Excel lit les accents correctement
  const csv = "﻿" + lines.map((l) => l.map((v) => cell(String(v ?? ""))).join(";")).join("\r\n") + "\r\n";
  const name = `registre-releves_${from}_${to}${type ? `_${type}` : ""}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
