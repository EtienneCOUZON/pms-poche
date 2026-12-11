import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { today } from "@/lib/dates";
import { dailyCheckToday, planToday } from "@/lib/tasks";
import { AnalysisRow, CheckRow, CleanRow, InstrumentRow, TempRow } from "@/components/Releves";
import { Flash, type Msg } from "@/components/ui";

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} ${d} ${MONTHS[m - 1]}`;
};

/** « Mes relevés » : les relevés du jour à faire (calculés à partir du plan), puis la saisie et le registre. */
export default async function Aujourdhui({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();

  const [plan, check, ncs] = await Promise.all([
    planToday(s.uid),
    dailyCheckToday(s.uid),
    all<{ id: number; description: string }>("SELECT id, description FROM nonconformities WHERE user_id = ? AND closed_at IS NULL ORDER BY id DESC", [s.uid]),
  ]);

  const tempsTodo = plan.equipments.filter((e) => e.value === null);
  // Les nettoyages « après chaque fabrication » dépendent des lots : ils restent dans le plan de nettoyage, pas dans la liste du jour
  const cleanDue = plan.cleaning.filter((p) => p.due && p.frequency !== "fabrication");
  const insDue = plan.instruments.filter((i) => i.due);
  const anaDue = plan.analyses.filter((a) => a.left > 0);
  const left = tempsTodo.length + cleanDue.length + insDue.length + anaDue.length + (check ? 0 : 1);

  return (
    <>
      <section className="panel">
        <span className="pill">{longDate(d)}</span>
        <h1>Mes relevés</h1>
        <p>{left === 0 ? "Tout est fait pour aujourd'hui. Bravo." : `Encore ${left} relevé${left > 1 ? "s" : ""} à faire aujourd'hui.`}</p>
      </section>
      <Flash {...m} />

      {ncs.length > 0 && (
        <Link href="/non-conformites" className="card" style={{ display: "block", textDecoration: "none", color: "inherit", borderColor: "var(--red)" }}>
          <span className="pill bad">{ncs.length} non-conformité{ncs.length > 1 ? "s" : ""} à clôturer</span>
          <div style={{ marginTop: 6 }}><b>{ncs[0].description}</b></div>
          <div className="meta">Renseignez la cause et le devenir des produits, puis clôturez.</div>
        </Link>
      )}

      <section className="card">
        <h2>Relevés du jour à faire</h2>
        {left === 0 ? (
          <p className="alldone">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Tout est fait pour aujourd&apos;hui.
          </p>
        ) : (
          <div className="rl-list">
            {tempsTodo.map((e) => <TempRow key={e.id} e={e} back="/" />)}
            {cleanDue.map((p) => <CleanRow key={p.id} p={p} back="/" />)}
            {!check && <CheckRow check={null} back="/" />}
            {insDue.map((i) => <InstrumentRow key={i.id} i={i} />)}
            {anaDue.map((a) => <AnalysisRow key={a.id} a={a} />)}
          </div>
        )}
      </section>

      <Link href="/releves" className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </span>
        <span className="tx"><b>Renseigner un relevé</b><small>Température, nettoyage, contrôle, analyse</small></span>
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
