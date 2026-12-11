import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { one, run } from "@/lib/db";
import { nowStamp, stampAt } from "@/lib/dates";
import { KINDS, fieldsOf, recordFromFields, type Kind } from "@/lib/releves";

type Item = { id?: unknown; kind?: unknown; fields?: unknown; at?: unknown };

/**
 * Envoi des relevés notés hors ligne (températures, nettoyages, contrôles visuels).
 * Chaque relevé porte l'identifiant donné par le téléphone : un renvoi (réponse perdue) ne crée jamais de doublon.
 * L'heure enregistrée est celle de la saisie sur le téléphone.
 */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return Response.json({ error: "Session expirée : reconnectez-vous pour envoyer vos relevés." }, { status: 401 });
  let items: Item[] = [];
  try {
    const body = await req.json();
    items = Array.isArray(body?.items) ? body.items.slice(0, 200) : [];
  } catch {
    return Response.json({ error: "Requête illisible." }, { status: 400 });
  }

  const results: { id: string; ok: boolean; msg: string }[] = [];
  for (const it of items) {
    const id = String(it.id ?? "").slice(0, 64);
    const kind = String(it.kind ?? "") as Kind;
    if (!id || !KINDS.includes(kind) || !it.fields || typeof it.fields !== "object") {
      results.push({ id, ok: false, msg: "Relevé illisible." });
      continue;
    }
    if (await one("SELECT client_id FROM offline_receipts WHERE client_id = ?", [`${s.uid}:${id}`])) {
      results.push({ id, ok: true, msg: "Déjà enregistré." });
      continue;
    }
    const r = await recordFromFields(s.uid, kind, fieldsOf(it.fields as Record<string, unknown>), stampAt(it.at), true);
    if (r.ok) await run("INSERT OR IGNORE INTO offline_receipts (client_id, user_id, created_at) VALUES (?, ?, ?)", [`${s.uid}:${id}`, s.uid, nowStamp()]);
    results.push({ id, ok: r.ok, msg: r.ok ? r.msg : r.erreur });
  }
  revalidatePath("/", "layout");
  return Response.json({ results });
}
