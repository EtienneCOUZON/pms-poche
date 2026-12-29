"use server";

import { revalidatePath } from "next/cache";
import { one, run } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, nowStamp, today } from "@/lib/dates";
import { back, go, txt } from "@/lib/form";
import { PAUSE_REASONS, pauseSpan } from "@/lib/inactivite";

const done = (path: string, ok: string): never => {
  revalidatePath("/", "layout");
  go(path, { ok });
};
const iso = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

/** Déclare une période sans activité : les relevés ne sont plus demandés et les registres l'indiquent */
export async function addPause(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/sans-activite");
  const start = iso(txt(f, "start_on"));
  const end = iso(txt(f, "end_on"));
  if (!start || !end) go(ret, { erreur: "Indiquez la date de début et la date de fin." });
  if (end < start) go(ret, { erreur: "La date de fin doit être après la date de début." });
  const preset = txt(f, "reason_preset");
  const reason = [PAUSE_REASONS.includes(preset) ? preset : "", txt(f, "reason")].filter(Boolean).join(" : ");
  if (!reason) go(ret, { erreur: "Indiquez le motif (congés, fermeture saisonnière…)." });
  const clash = await one<{ start_on: string; end_on: string }>(
    "SELECT start_on, end_on FROM inactivity_periods WHERE user_id = ? AND cancelled_at IS NULL AND start_on <= ? AND end_on >= ?",
    [s.uid, end, start],
  );
  if (clash) go(ret, { erreur: `Une période sans activité est déjà déclarée ${pauseSpan(clash)}.` });
  await run("INSERT INTO inactivity_periods (user_id, start_on, end_on, reason, author, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    s.uid, start, end, reason, txt(f, "author"), nowStamp(),
  ]);
  done(ret, `Période sans activité enregistrée ${pauseSpan({ start_on: start, end_on: end })} : aucun relevé ne sera demandé.`);
}

/** Reprise de l'activité aujourd'hui : la période s'arrête hier (annulée si elle commençait aujourd'hui ou plus tard) */
export async function resumeToday(f: FormData) {
  const s = await requireUser();
  const ret = back(f, "/");
  const d = today();
  const p = await one<{ id: number; start_on: string; end_on: string }>(
    "SELECT id, start_on, end_on FROM inactivity_periods WHERE id = ? AND user_id = ? AND cancelled_at IS NULL",
    [Number(txt(f, "id")), s.uid],
  );
  if (!p) go(ret, { erreur: "Période introuvable." });
  if (p!.start_on >= d) {
    await run("UPDATE inactivity_periods SET cancelled_at = ?, cancel_reason = ?, cancelled_by = ? WHERE id = ? AND user_id = ?", [
      nowStamp(), "Reprise de l'activité", txt(f, "author"), p!.id, s.uid,
    ]);
  } else {
    await run("UPDATE inactivity_periods SET end_on = ? WHERE id = ? AND user_id = ?", [addDays(d, -1), p!.id, s.uid]);
  }
  done(ret, "Activité reprise : les relevés du jour sont de nouveau demandés.");
}
