import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { planToday } from "@/lib/tasks";
import { analysisWork } from "@/lib/analyses";
import { controlsToday } from "@/lib/controles";
import { AddRecord, AnalysisRow, CleanRow, ResultRow, ControlRow, InstrumentRow, TempRow } from "@/components/Releves";
import RelTabs from "@/components/RelTabs";
import { Back, Flash } from "@/components/ui";

const Edit = ({ href, t }: { href: string; t: string }) => (
  <Link href={href} className="editplan">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
    {t}
  </Link>
);

const Empty = ({ t }: { t: string }) => <p className="meta" style={{ margin: 0 }}>{t}</p>;

/** Renseigner un relevé : un onglet par type, avec une coche verte quand c'est déjà fait aujourd'hui */
export default async function Releves({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string; onglet?: string }> }) {
  const s = await requireUser();
  const m = await searchParams;
  const [plan, controls, work] = await Promise.all([planToday(s.uid), controlsToday(s.uid), analysisWork(s.uid)]);
  const { equipments: eqs, cleaning, instruments } = plan;
  const of = (k: string) => controls.filter((c) => c.kind === k);
  const b = (k: string) => `/releves?onglet=${k}`;
  const todo = {
    temp: eqs.filter((e) => e.value === null).length,
    nettoyage: cleaning.filter((p) => p.due && p.frequency !== "fabrication").length,
    maintenance: of("maintenance").filter((c) => c.due).length,
    nuisibles: of("nuisibles").filter((c) => c.due).length,
    analyses: instruments.filter((i) => i.due).length + work.todo.length,
    autre: of("autre").filter((c) => c.due).length,
  };

  const tabs = [
    {
      key: "temp",
      label: "Maîtrise des températures",
      badge: todo.temp,
      content: (
        <>
          <section className="card">
            {eqs.length === 0 ? <Empty t="Aucune enceinte dans votre plan." /> : <div className="rl-list">{eqs.map((e) => <TempRow key={e.id} e={e} back={b("temp")} />)}</div>}
          </section>
          <AddRecord kind="temperature" back={b("temp")} />
          <Edit href="/plan/temperatures" t="Modifier le plan de maîtrise des températures" />
        </>
      ),
    },
    {
      key: "nettoyage",
      label: "Nettoyage et désinfection",
      badge: todo.nettoyage,
      content: (
        <>
          <section className="card">
            {cleaning.length === 0 ? <Empty t="Aucune tâche dans votre plan." /> : <div className="rl-list">{cleaning.map((p) => <CleanRow key={p.id} p={p} back={b("nettoyage")} />)}</div>}
          </section>
          <AddRecord kind="nettoyage" back={b("nettoyage")} />
          <Edit href="/plan/nettoyage" t="Modifier le plan de nettoyage et désinfection" />
        </>
      ),
    },
    {
      key: "maintenance",
      label: "Maintenance",
      badge: todo.maintenance,
      content: (
        <>
          <section className="card">
            {of("maintenance").length === 0 ? <Empty t="Aucune maintenance prévue." /> : <div className="rl-list">{of("maintenance").map((c) => <ControlRow key={c.id} c={c} back={b("maintenance")} />)}</div>}
          </section>
          <AddRecord kind="maintenance" back={b("maintenance")} />
          <Edit href="/plan/maintenance" t="Modifier le plan de maintenance" />
        </>
      ),
    },
    {
      key: "nuisibles",
      label: "Gestion des nuisibles",
      badge: todo.nuisibles,
      content: (
        <>
          <section className="card">
            {of("nuisibles").length === 0 ? <Empty t="Aucun contrôle prévu." /> : <div className="rl-list">{of("nuisibles").map((c) => <ControlRow key={c.id} c={c} back={b("nuisibles")} />)}</div>}
          </section>
          <AddRecord kind="nuisibles" back={b("nuisibles")} />
          <Edit href="/plan/nuisibles" t="Modifier le plan de gestion des nuisibles" />
        </>
      ),
    },
    {
      key: "analyses",
      label: "Analyse et contrôle",
      badge: todo.analyses,
      content: (
        <>
          <section className="card">
            <div className="rl-list">
              {work.todo.map((a) => <AnalysisRow key={`a${a.id}`} a={a} />)}
              {work.waiting.map((r) => <ResultRow key={`r${r.id}`} r={r} />)}
              {instruments.map((i) => <InstrumentRow key={i.id} i={i} />)}
              <Link href="/analyses" className="rl none">
                <span className="dot none" />
                <span className="tx"><b>Noter une analyse</b><span className="meta">Prélèvement envoyé ou résultat reçu</span></span>
                <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </Link>
            </div>
          </section>
          <AddRecord kind="analyse" back={b("analyses")} />
          <Edit href="/plan/analyses" t="Modifier le plan de contrôle et d'analyse" />
        </>
      ),
    },
    {
      key: "autre",
      label: "Autre",
      badge: todo.autre,
      content: (
        <>
          <section className="card">
            {of("autre").length === 0 ? <Empty t="Aucun relevé prévu." /> : <div className="rl-list">{of("autre").map((c) => <ControlRow key={c.id} c={c} back={b("autre")} />)}</div>}
          </section>
          <AddRecord kind="autre" back={b("autre")} />
          <Edit href="/plan/autres" t="Modifier le plan des autres relevés" />
        </>
      ),
    },
  ];

  return (
    <>
      <Back href="/" label="Relevés du jour" />
      <h1>Renseigner un relevé</h1>
      <p className="sub">
        Touchez une ligne pour la remplir. <span className="legend"><span className="dot done" aria-hidden="true" /> fait aujourd&apos;hui</span>
      </p>
      <Flash ok={m.ok} erreur={m.erreur} />
      <RelTabs tabs={tabs} initial={m.onglet} />
    </>
  );
}
