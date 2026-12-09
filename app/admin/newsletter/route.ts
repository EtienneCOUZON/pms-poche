import { all } from "@/lib/db";
import { getSession, isAdmin } from "@/lib/auth";

// Export CSV des abonnés à la newsletter, à importer dans l'outil d'envoi (Infomaniak Newsletter)
export async function GET() {
  const s = await getSession();
  if (!s || !isAdmin(s.email)) return new Response("Accès refusé", { status: 403 });
  const rows = await all<{ email: string; farm_name: string; phone: string; filieres: string; created_at: string; newsletter_at: string | null }>(
    "SELECT email, farm_name, phone, filieres, created_at, newsletter_at FROM users WHERE newsletter = 1 ORDER BY created_at",
  );
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [
    "email;ferme;telephone;filieres;inscription;choix_newsletter_le",
    ...rows.map((r) => [r.email, r.farm_name, r.phone, r.filieres, r.created_at, r.newsletter_at].map(esc).join(";")),
  ].join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abonnes-newsletter.csv"`,
    },
  });
}
