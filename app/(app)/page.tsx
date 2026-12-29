import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, fr, today } from "@/lib/dates";
import { planToday } from "@/lib/tasks";
import { AnalysisRow, CleanRow, ControlRow, InstrumentRow, ResultRow, TempRow } from "@/components/Releves";
import { analysisWork } from "@/lib/analyses";
import { controlsToday } from "@/lib/controles";
import { Flash, type Msg } from "@/components/ui";
import { pauseOn } from "@/lib/inactivite";
import { resumeToday } from "@/app/actions/inactivite";

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} ${d} ${MONTHS[m - 1]}`;
};

/** Relevés du jour à faire (calculés à partir du plan), ce qui est en attente, puis la saisie et le registre. */
export default async function Aujourdhui({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();

  const [plan, controls, work, pause] = await Promise.all([planToday(s.uid), controlsToday(s.uid), analysisWork(s.uid), pauseOn(s.uid, d)]);

  const tempsTodo = plan.equipments.filter((e) => e.value === null);
  // À faire aujourd'hui : ce qui est quotidien ou prévu à une date précise.
  // En attente : ce qui est dû sur la semaine, le mois ou l'année sans jour précis, les résultats d'analyse attendus,
  // les instruments à régler et les passages prévus dans les 30 jours.
  // Les nettoyages « après chaque fabrication » dépendent des lots : ils restent dans le plan de nettoyage
  const cleanAll = plan.cleaning.filter((p) => p.due && p.frequency !== "fabrication");
  const cleanDue = cleanAll.filter((p) => p.frequency === "jour");
  const cleanLater = cleanAll.filter((p) => p.frequency !== "jour");
  const ctlDue = controls.filter((c) => c.due && (c.next_on || c.frequency === "jour"));
  const ctlLater = controls.filter((c) => c.due && !c.next_on && c.frequency !== "jour");
  const soon = addDays(d, 30);
  const ctlSoon = controls.filter((c) => !c.due && c.next_on > d && c.next_on <= soon);
  const ins = plan.instruments.filter((i) => i.due || i.status === "a_regler");
  const left = tempsTodo.length + cleanDue.length + ctlDue.length;
  const waiting = cleanLater.length + ctlLater.length + ins.length + work.todo.length + work.waiting.length + ctlSoon.length;

  return (
    <>
      <section className="panel">
        <span className="pill">{longDate(d)}</span>
        <h1>{pause ? "Période sans activité" : "Relevés du jour à faire"}</h1>
        <p>
          {pause
            ? `Jusqu'au ${fr(pause.end_on)}${pause.reason ? ` (${pause.reason})` : ""} : aucun relevé n'est demandé.`
            : left === 0 ? "Tout est fait pour aujourd'hui. Bravo." : `Encore ${left} relevé${left > 1 ? "s" : ""} à faire aujourd'hui.`}
        </p>
      </section>
      <Flash {...m} />

      <section className="card">
        <h2>À faire aujourd&apos;hui</h2>
        {pause ? (
          <>
            <p className="meta" style={{ marginTop: -4 }}>
              Les registres indiquent la période au lieu de jours vides. Vous pouvez quand même noter un relevé si besoin.
            </p>
            <form action={resumeToday}>
              <input type="hidden" name="id" value={pause.id} />
              <input type="hidden" name="back" value="/" />
              <button className="btn" type="submit">Reprendre l&apos;activité aujourd&apos;hui</button>
            </form>
          </>
        ) : left === 0 ? (
          <p className="alldone">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Tout est fait pour aujourd&apos;hui.
          </p>
        ) : (
          <div className="rl-list">
            {tempsTodo.map((e) => <TempRow key={e.id} e={e} back="/" cat />)}
            {cleanDue.map((p) => <CleanRow key={p.id} p={p} back="/" cat />)}
            {ctlDue.map((c) => <ControlRow key={c.id} c={c} back="/" cat />)}
          </div>
        )}
      </section>

      <section className="card">
        <h2>En attente</h2>
        {waiting === 0 ? (
          <p className="meta" style={{ margin: 0 }}>Rien en attente.</p>
        ) : (
          <div className="rl-list">
            {work.waiting.map((r) => <ResultRow key={`r${r.id}`} r={r} cat />)}
            {work.todo.map((a) => <AnalysisRow key={`a${a.id}`} a={a} cat />)}
            {ins.map((i) => <InstrumentRow key={i.id} i={i} cat />)}
            {cleanLater.map((p) => <CleanRow key={p.id} p={p} back="/" cat />)}
            {ctlLater.map((c) => <ControlRow key={c.id} c={c} back="/" cat />)}
            {ctlSoon.map((c) => <ControlRow key={c.id} c={c} back="/" cat />)}
          </div>
        )}
      </section>

      <Link href="/releves" className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </span>
        <span className="tx"><b>Renseigner un relevé</b><small>Températures, nettoyage, maintenance, nuisibles…</small></span>
      </Link>

      {!pause && (
        <Link href="/sans-activite" className="btn ghost" style={{ marginTop: 4 }}>Déclarer une période sans activité</Link>
      )}

      <Link href="/historique" className="bigbtn alt">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
        </span>
        <span className="tx"><b>Registre des relevés</b><small>Tout ce qui a été noté, en tableau</small></span>
      </Link>
    </>
  );
}
