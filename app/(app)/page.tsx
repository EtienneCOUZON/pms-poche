import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
import { dailyCheckToday, planToday } from "@/lib/tasks";
import { AnalysisRow, CheckRow, CleanRow, ControlRow, InstrumentRow, TempRow } from "@/components/Releves";
import { controlsToday, pending } from "@/lib/controles";
import { fr } from "@/lib/dates";
import { Flash, type Msg } from "@/components/ui";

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

  const [plan, check, controls, wait] = await Promise.all([planToday(s.uid), dailyCheckToday(s.uid), controlsToday(s.uid), pending(s.uid)]);

  const tempsTodo = plan.equipments.filter((e) => e.value === null);
  // Les nettoyages « après chaque fabrication » dépendent des lots : ils restent dans le plan de nettoyage, pas dans la liste du jour
  const cleanDue = plan.cleaning.filter((p) => p.due && p.frequency !== "fabrication");
  const insDue = plan.instruments.filter((i) => i.due);
  const anaDue = plan.analyses.filter((a) => a.left > 0);
  const ctlDue = controls.filter((c) => c.due);
  const left = tempsTodo.length + cleanDue.length + ctlDue.length + insDue.length + anaDue.length + (check ? 0 : 1);
  const waiting = wait.samples.length + wait.upcoming.length + wait.instruments.length;
  const KIND = { maintenance: "Maintenance", nuisibles: "Nuisibles", autre: "Contrôle" } as const;

  return (
    <>
      <section className="panel">
        <span className="pill">{longDate(d)}</span>
        <h1>Relevés du jour à faire</h1>
        <p>{left === 0 ? "Tout est fait pour aujourd'hui. Bravo." : `Encore ${left} relevé${left > 1 ? "s" : ""} à faire aujourd'hui.`}</p>
      </section>
      <Flash {...m} />

      <section className="card">
        <h2>À faire aujourd&apos;hui</h2>
        {left === 0 ? (
          <p className="alldone">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Tout est fait pour aujourd&apos;hui.
          </p>
        ) : (
          <div className="rl-list">
            {tempsTodo.map((e) => <TempRow key={e.id} e={e} back="/" />)}
            {cleanDue.map((p) => <CleanRow key={p.id} p={p} back="/" />)}
            {ctlDue.map((c) => <ControlRow key={c.id} c={c} back="/" />)}
            {!check && <CheckRow check={null} back="/" />}
            {insDue.map((i) => <InstrumentRow key={i.id} i={i} />)}
            {anaDue.map((a) => <AnalysisRow key={a.id} a={a} />)}
          </div>
        )}
      </section>

      <section className="card">
        <h2>En attente</h2>
        {waiting === 0 ? (
          <p className="meta" style={{ margin: 0 }}>Rien en attente.</p>
        ) : (
          <ul className="list">
            {wait.samples.map((x) => (
              <li key={`s${x.id}`}>
                <Link href="/analyses" className="rowlink"><b>{x.target}</b><div className="meta">Résultat d&apos;analyse attendu · envoyé le {fr(x.sent_on)}</div></Link>
              </li>
            ))}
            {wait.instruments.map((x) => (
              <li key={`i${x.id}`}>
                <Link href="/mesures" className="rowlink"><b>{x.name}</b><div className="meta">Instrument à régler</div></Link>
              </li>
            ))}
            {wait.upcoming.map((x) => (
              <li key={`c${x.id}`}>
                <Link href={`/releves?onglet=${x.kind}`} className="rowlink"><b>{x.label}</b><div className="meta">{KIND[x.kind]} · prévu le {fr(x.next_on)}</div></Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link href="/releves" className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </span>
        <span className="tx"><b>Renseigner un relevé</b><small>Températures, nettoyage, maintenance, nuisibles…</small></span>
      </Link>

      <Link href="/historique" className="bigbtn alt">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
        </span>
        <span className="tx"><b>Registre des relevés</b><small>Tout ce qui a été noté, en tableau</small></span>
      </Link>
    </>
  );
}
