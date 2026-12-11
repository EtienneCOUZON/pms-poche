import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { num } from "@/lib/dates";
import { dailyCheckToday, planToday } from "@/lib/tasks";
import { addCleaning, addEquipment, archiveEquipment } from "@/app/actions/saisies";
import { AnalysisRow, CheckRow, CleanRow, InstrumentRow, TempRow } from "@/components/Releves";
import { Author, Back, Flash, type Msg } from "@/components/ui";

/** Renseigner un relevé : tous les relevés possibles, avec une coche verte quand c'est déjà fait aujourd'hui. */
export default async function Releves({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const [plan, check] = await Promise.all([planToday(s.uid), dailyCheckToday(s.uid)]);
  const { equipments: eqs, cleaning, instruments, analyses } = plan;

  return (
    <>
      <Back href="/" label="Mes relevés" />
      <h1>Renseigner un relevé</h1>
      <p className="sub">
        Touchez une ligne pour la remplir. <span className="legend"><span className="dot done" aria-hidden="true" /> déjà fait aujourd&apos;hui</span>
      </p>
      <Flash {...m} />

      <section className="card">
        <h2>Températures</h2>
        {eqs.length === 0 ? (
          <p className="meta">Aucune enceinte. <a href="#enceintes">Ajoutez votre première enceinte</a>.</p>
        ) : (
          <div className="rl-list">{eqs.map((e) => <TempRow key={e.id} e={e} back="/releves" />)}</div>
        )}
      </section>

      <section className="card" id="nettoyage">
        <h2>Nettoyage</h2>
        <div className="rl-list">
          {cleaning.map((p) => <CleanRow key={p.id} p={p} back="/releves" />)}
          <details className="rl none" data-row="c-autre">
            <summary>
              <span className="dot none" />
              <span className="tx"><b>Autre nettoyage</b><span className="meta">Ponctuel : murs, plafonds, reprise après fermeture…</span><span className="q">Noté hors ligne · envoi au retour du réseau</span></span>
              <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </summary>
            <div className="rl-body">
              <form action={addCleaning} data-offline="cleaning" data-row="c-autre">
                <input type="hidden" name="back" value="/releves" />
                <label htmlFor="c-zone">Zone ou matériel</label>
                <input id="c-zone" name="zone" placeholder="ex. murs de la fromagerie" required />
                <Author id="c-autre-a" />
                <button className="btn" type="submit">Nettoyage fait</button>
              </form>
            </div>
          </details>
        </div>
        <Link href="/plan/nettoyage" className="hint" style={{ display: "inline-block", marginTop: 10 }}>Modifier le plan de nettoyage →</Link>
      </section>

      <section className="card">
        <h2>Contrôles visuels</h2>
        <div className="rl-list"><CheckRow check={check} back="/releves" /></div>
      </section>

      {instruments.length > 0 && (
        <section className="card">
          <h2>Mesures de contrôle</h2>
          <div className="rl-list">{instruments.map((i) => <InstrumentRow key={i.id} i={i} />)}</div>
        </section>
      )}

      <section className="card">
        <h2>Analyses</h2>
        <div className="rl-list">
          {analyses.map((a) => <AnalysisRow key={a.id} a={a} />)}
          <Link href="/analyses" className="rl none">
            <span className="dot none" />
            <span className="tx"><b>Noter une analyse</b><span className="meta">Prélèvement envoyé ou résultat reçu</span></span>
            <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        </div>
      </section>

      <details className="card" id="enceintes">
        <summary>Mes enceintes ({eqs.length})</summary>
        <ul className="list" style={{ marginTop: 10 }}>
          {eqs.map((e) => (
            <li key={e.id}>
              <span>{e.name} <span className="meta">· {num(e.min_temp)} à {num(e.max_temp)} °C</span></span>
              <form action={archiveEquipment}>
                <input type="hidden" name="id" value={e.id} />
                <button className="linkbtn" type="submit">Retirer</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addEquipment}>
          <label htmlFor="eq-name">Nouvelle enceinte</label>
          <input id="eq-name" name="name" placeholder="ex. Cave d'affinage, vitrine, congélateur" required />
          <div className="row">
            <div>
              <label htmlFor="min">Mini (°C)</label>
              <input id="min" name="min_temp" inputMode="decimal" placeholder="0" required />
            </div>
            <div>
              <label htmlFor="max">Maxi (°C)</label>
              <input id="max" name="max_temp" inputMode="decimal" placeholder="4" required />
            </div>
          </div>
          <p className="hint">Congélateur ou chambre négative de 10 m³ ou plus : l&apos;enregistrement continu de la température est obligatoire.</p>
          <button className="btn ghost" type="submit">Ajouter l&apos;enceinte</button>
        </form>
      </details>
    </>
  );
}
