import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { CANCELLABLE, type Cancellable } from "@/lib/db";
import { fr } from "@/lib/dates";
import { registre, TYPES } from "@/lib/registre";
import { Back, CancelForm, CancelledNote, Flash } from "@/components/ui";

/** Détail d'un relevé du registre, avec l'annulation (motif obligatoire, la ligne reste visible) */
export default async function Saisie({ searchParams }: { searchParams: Promise<{ t?: string; id?: string; ok?: string; erreur?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const table = String(sp.t ?? "") as Cancellable;
  const id = Number(sp.id);
  if (!CANCELLABLE.includes(table) || !id) notFound();
  const [r] = await registre(s.uid, "2000-01-01", "2999-12-31", { table, id });
  if (!r) notFound();
  const back = `/historique/saisie?t=${table}&id=${id}`;
  return (
    <>
      <Back href="/historique" label="Registre des relevés" />
      <h1>{r.name}</h1>
      <p className="sub">{TYPES[r.type]} · {fr(r.ts.slice(0, 10))} à {r.ts.slice(11)}</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <section className="card">
        <dl className="kv">
          <dt>Résultat</dt><dd className={r.cancelled_at ? "cancelled" : ""}>{r.value}</dd>
          <dt>Conforme</dt><dd>{r.ok ? <span className="pill">Oui</span> : <span className="pill bad">Non</span>}</dd>
          <dt>Fait par</dt><dd>{r.author || "—"}</dd>
          {r.detail && <><dt>{r.type === "temperature" ? "Action" : "Remarque"}</dt><dd>{r.detail}</dd></>}
        </dl>
        <CancelledNote at={r.cancelled_at} reason={r.cancel_reason} by={r.cancelled_by} />
        {!r.cancelled_at && <CancelForm table={table} id={id} back={back} />}
      </section>
    </>
  );
}
