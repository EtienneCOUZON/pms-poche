import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, today } from "@/lib/dates";
import { PAUSE_REASONS, pauseSpan } from "@/lib/inactivite";
import { addPause, resumeToday } from "@/app/actions/inactivite";
import { Author, Back, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";

type P = {
  id: number; start_on: string; end_on: string; reason: string; author: string; created_at: string;
  cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string;
};

/** Périodes sans activité : congés, fermeture saisonnière, tarissement… Aucun relevé n'est demandé ni attendu dans les registres. */
export default async function SansActivite({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();
  const rows = await all<P>(
    "SELECT id, start_on, end_on, reason, author, created_at, cancelled_at, cancel_reason, cancelled_by FROM inactivity_periods WHERE user_id = ? ORDER BY start_on DESC, id DESC",
    [s.uid],
  );
  const here = "/sans-activite";

  return (
    <>
      <Back href="/" label="Relevés du jour" />
      <h1>Périodes sans activité</h1>
      <p className="sub">Congés, fermeture saisonnière, tarissement… Pendant ces jours, aucun relevé n&apos;est demandé et les registres indiquent la période au lieu de jours vides.</p>
      <Flash {...m} />

      <form action={addPause} className="card">
        <h2>Déclarer une période</h2>
        <div className="row">
          <div><label htmlFor="start_on">Du</label><input id="start_on" name="start_on" type="date" required defaultValue={d} /></div>
          <div><label htmlFor="end_on">Au (inclus)</label><input id="end_on" name="end_on" type="date" required /></div>
        </div>
        <label htmlFor="reason_preset">Motif</label>
        <select id="reason_preset" name="reason_preset" defaultValue="Congés">
          {PAUSE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          <option value="">Autre (préciser)</option>
        </select>
        <input name="reason" placeholder="Précision (facultatif)" aria-label="Précision" style={{ marginTop: 8 }} />
        <p className="hint">Le jour où vous reprenez plus tôt que prévu, un bouton « Reprendre aujourd&apos;hui » apparaît sur l&apos;accueil.</p>
        <Author />
        <button className="btn" type="submit">Enregistrer la période</button>
      </form>

      <section className="card">
        <h2>Périodes déclarées</h2>
        {rows.length === 0 ? (
          <p className="meta">Aucune pour l&apos;instant.</p>
        ) : (
          <ul className="list">
            {rows.map((p) => {
              const now = !p.cancelled_at && p.start_on <= d && p.end_on >= d;
              const future = !p.cancelled_at && p.start_on > d;
              return (
                <li key={p.id} className="block">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <span className={p.cancelled_at ? "cancelled" : ""}>
                      <b>{pauseSpan(p).replace(/^./, (c) => c.toUpperCase())}</b>
                      <div className="meta">{p.reason}{p.author ? ` · déclarée par ${p.author}` : ""} le {fr(p.created_at)}</div>
                    </span>
                    {now ? <span className="pill todo">En cours</span> : future ? <span className="pill grey">À venir</span> : null}
                  </div>
                  <CancelledNote at={p.cancelled_at} reason={p.cancel_reason} by={p.cancelled_by} />
                  {now && (
                    <form action={resumeToday} style={{ marginTop: 8 }}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="back" value={here} />
                      <button className="btn small ghost" type="submit">Reprendre l&apos;activité aujourd&apos;hui</button>
                    </form>
                  )}
                  {!p.cancelled_at && <CancelForm table="inactivity_periods" id={p.id} back={here} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
