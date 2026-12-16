"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { catOf } from "@/lib/import-defs";
import { importRows, type ImportResult, type Row } from "@/lib/import";
import { go, txt } from "@/lib/form";

/** Saisie à l'unité : un relevé précédent, avec sa date */
export async function importOne(f: FormData) {
  const s = await requireUser();
  const cat = txt(f, "cat");
  const def = catOf(cat);
  if (!def) go("/importer");
  const path = `/importer/${cat}`;
  const v: Record<string, string> = {};
  for (const fd of def!.fields) v[fd.key] = txt(f, fd.key === "auteur" ? "author" : `f_${fd.key}`);
  const r = await importRows(s.uid, cat, [{ line: 1, v }]);
  revalidatePath("/", "layout");
  if (r.errors.length) go(path, { erreur: r.errors[0].msg });
  go(path, { ok: r.added ? "Enregistré à sa date. Vous pouvez saisir le suivant." : "Déjà enregistré : rien n'a été ajouté." });
}

/** Fichier Excel : lignes déjà mises en correspondance dans le navigateur, envoyées par paquets */
export async function importBatch(cat: string, rows: Row[]): Promise<ImportResult> {
  const s = await requireUser();
  if (!catOf(cat) || !Array.isArray(rows) || rows.length > 1000) return { added: 0, skipped: 0, errors: [{ line: 0, msg: "Envoi refusé." }] };
  const clean = rows.map((r) => ({
    line: Number(r?.line) || 0,
    v: Object.fromEntries(Object.entries(r?.v ?? {}).map(([k, x]) => [String(k), String(x ?? "").slice(0, 2000)])),
  }));
  const r = await importRows(s.uid, cat, clean);
  revalidatePath("/", "layout");
  return r;
}
