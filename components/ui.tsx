import Link from "next/link";
import { cancelEntry } from "@/app/actions/saisies";
import { all, type Cancellable } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fr } from "@/lib/dates";
import { CANCEL_REASONS } from "@/lib/ref";

export type Msg = Promise<{ ok?: string; erreur?: string }>;

export function Flash({ ok, erreur }: { ok?: string; erreur?: string }) {
  if (erreur) return <p className="flash err" role="alert">{erreur}</p>;
  if (ok) return <p className="flash ok" role="status">{ok}</p>;
  return null;
}

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="back-link">
      ← {label}
    </Link>
  );
}

/** Champ « Fait par » commun à toutes les saisies : liste de l'équipe (Mon plan → Équipe) si elle existe, sinon saisie libre */
export async function Author({ id = "author" }: { id?: string }) {
  const s = await getSession();
  const team = s ? await all<{ name: string }>("SELECT name FROM team_members WHERE user_id = ? AND archived = 0 ORDER BY name", [s.uid]) : [];
  return (
    <>
      <label htmlFor={id}>Fait par</label>
      {team.length > 0 ? (
        <select id={id} name="author" defaultValue="">
          <option value="">Choisir…</option>
          {team.map((t) => (
            <option key={t.name} value={t.name}>{t.name}</option>
          ))}
        </select>
      ) : (
        <input id={id} name="author" placeholder="Prénom" autoComplete="given-name" />
      )}
    </>
  );
}

/** Annuler une saisie avec motif (elle reste visible, barrée) */
export function CancelForm({ table, id, back }: { table: Cancellable; id: number; back: string }) {
  return (
    <details className="no-print" style={{ marginTop: 6 }}>
      <summary style={{ fontSize: 13.5 }}>Annuler cette saisie</summary>
      <form action={cancelEntry} style={{ marginTop: 8 }}>
        <input type="hidden" name="table" value={table} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back" value={back} />
        <label htmlFor={`cr-${table}-${id}`}>Motif (obligatoire)</label>
        <select id={`cr-${table}-${id}`} name="reason_preset" required defaultValue="">
          <option value="" disabled>Choisir…</option>
          {CANCEL_REASONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <input name="reason" placeholder="Précision (facultatif)" aria-label="Précision" style={{ marginTop: 8 }} />
        <Author id={`ca-${table}-${id}`} />
        <p className="hint">La saisie disparaît des calculs mais reste visible, barrée, avec le motif et votre nom.</p>
        <button className="btn small ghost" type="submit" style={{ marginTop: 8 }}>Supprimer cette saisie</button>
      </form>
    </details>
  );
}

export function CancelledNote({ at, reason, by }: { at: string | null; reason: string | null; by?: string | null }) {
  if (!at) return null;
  return (
    <div className="meta" style={{ color: "var(--red)" }}>
      Annulé le {fr(at)}{by ? ` par ${by}` : ""} : {reason}
    </div>
  );
}
