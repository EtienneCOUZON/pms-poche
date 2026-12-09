import Link from "next/link";
import { cancelEntry } from "@/app/actions/saisies";
import type { Cancellable } from "@/lib/db";
import { fr } from "@/lib/dates";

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

/** Champ « Fait par » commun à toutes les saisies */
export function Author({ id = "author" }: { id?: string }) {
  return (
    <>
      <label htmlFor={id}>Fait par</label>
      <input id={id} name="author" placeholder="Prénom" autoComplete="given-name" />
    </>
  );
}

/** Annuler une saisie avec motif (elle reste visible, barrée) */
export function CancelForm({ table, id, back }: { table: Cancellable; id: number; back: string }) {
  return (
    <details className="no-print" style={{ marginTop: 6 }}>
      <summary style={{ fontSize: 13.5 }}>Annuler cette saisie</summary>
      <form action={cancelEntry} style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <input type="hidden" name="table" value={table} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="back" value={back} />
        <input name="reason" placeholder="Motif (ex. erreur de saisie)" required aria-label="Motif de l'annulation" />
        <button className="btn small ghost" type="submit">Annuler</button>
      </form>
    </details>
  );
}

export function CancelledNote({ at, reason }: { at: string | null; reason: string | null }) {
  if (!at) return null;
  return (
    <div className="meta" style={{ color: "var(--red)" }}>
      Annulé le {fr(at)} : {reason}
    </div>
  );
}
