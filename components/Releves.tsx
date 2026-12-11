import Link from "next/link";
import { addCleaning, addDailyCheck, addReading } from "@/app/actions/saisies";
import { Author } from "@/components/ui";
import TempField from "@/components/TempField";
import { fr, num, today } from "@/lib/dates";
import { FREQUENCES } from "@/lib/ref";
import type { Eq, PlanLine } from "@/lib/today";
import type { AnalysisDue, InstrumentDue } from "@/lib/tasks";

/**
 * Lignes de relevés, communes à « Mes relevés » (ce qui reste à faire) et à « Renseigner un relevé » (tout).
 * Une ligne s'ouvre au toucher et contient son formulaire. La pastille dit si c'est fait aujourd'hui.
 * Les formulaires marqués data-offline restent utilisables sans réseau (envoyés au retour de la connexion).
 */

type State = "done" | "todo" | "bad" | "none";


function Dot({ state }: { state: State }) {
  return (
    <span className={`dot ${state}`} aria-label={state === "done" ? "Fait aujourd'hui" : state === "bad" ? "Hors limites" : state === "todo" ? "À faire" : undefined}>
      {state === "done" && (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      )}
      {state === "bad" && "!"}
    </span>
  );
}

function Head({ state, title, meta }: { state: State; title: string; meta: React.ReactNode }) {
  return (
    <>
      <Dot state={state} />
      <span className="tx">
        <b>{title}</b>
        <span className="meta">{meta}</span>
        <span className="q">Noté hors ligne · envoi au retour du réseau</span>
      </span>
      <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </>
  );
}

function Row({ k, state, title, meta, open, children }: { k: string; state: State; title: string; meta: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  return (
    <details className={`rl ${state}`} id={k} data-row={k} open={open}>
      <summary><Head state={state} title={title} meta={meta} /></summary>
      <div className="rl-body">{children}</div>
    </details>
  );
}

/** Température d'une enceinte */
export function TempRow({ e, back, open }: { e: Eq; back: string; open?: boolean }) {
  const k = `t-${e.id}`;
  const state: State = e.value === null ? "todo" : e.conform ? "done" : "bad";
  const limits = `${num(e.min_temp)} à ${num(e.max_temp)} °C`;
  return (
    <Row
      k={k}
      state={state}
      title={e.name}
      open={open}
      meta={e.value === null ? `Température · ${limits}` : `${num(e.value)} °C à ${e.at?.slice(11)} · ${limits}`}
    >
      <form action={addReading} data-offline="reading" data-row={k}>
        <input type="hidden" name="equipment_id" value={e.id} />
        <input type="hidden" name="back" value={back} />
        <TempField id={k} min={Number(e.min_temp)} max={Number(e.max_temp)}>
          <Author id={`${k}-a`} />
        </TempField>
        <button className="btn" type="submit">{e.value === null ? "Enregistrer" : "Enregistrer un nouveau relevé"}</button>
      </form>
    </Row>
  );
}

/** Une ligne du plan de nettoyage */
export function CleanRow({ p, back, open }: { p: PlanLine; back: string; open?: boolean }) {
  const k = `c-${p.id}`;
  const doneToday = !!p.last && p.last.startsWith(today());
  const state: State = doneToday ? "done" : p.due ? "todo" : "none";
  const when = doneToday ? `Fait à ${p.last!.slice(11)}` : p.last ? `Dernier : ${fr(p.last.slice(0, 10))}` : "Jamais fait";
  return (
    <Row k={k} state={state} title={p.zone} open={open} meta={`${FREQUENCES[p.frequency] ?? "Nettoyage"} · ${when}`}>
      <form action={addCleaning} data-offline="cleaning" data-row={k}>
        <input type="hidden" name="plan_id" value={p.id} />
        <input type="hidden" name="back" value={back} />
        <div className="row">
          <div><Author id={`${k}-a`} /></div>
          <div>
            <label htmlFor={`${k}-n`}>Remarque</label>
            <input id={`${k}-n`} name="notes" placeholder="facultatif" />
          </div>
        </div>
        {p.product && <p className="hint">Produit : {p.product}</p>}
        <button className="btn" type="submit">Nettoyage fait</button>
      </form>
    </Row>
  );
}

/** Contrôles visuels du jour (tenues, mains, locaux, étiquettes) */
export function CheckRow({ check, back, open }: { check: { ok: number; notes: string; created_at: string } | null; back: string; open?: boolean }) {
  const k = "v";
  const state: State = !check ? "todo" : check.ok ? "done" : "bad";
  return (
    <Row
      k={k}
      state={state}
      title="Contrôles visuels du jour"
      open={open}
      meta={check ? `${check.ok ? "RAS" : `Anomalie : ${check.notes}`} · à ${check.created_at.slice(11)}` : "Tenues, lavage des mains, locaux, étiquettes"}
    >
      <form action={addDailyCheck} data-offline="check" data-row={k}>
        <input type="hidden" name="ok" value="1" />
        <input type="hidden" name="back" value={back} />
        <Author id={`${k}-a`} />
        <button className="btn" type="submit">Tout est en ordre (RAS)</button>
      </form>
      <details className="sub-details">
        <summary>Signaler une anomalie</summary>
        <form action={addDailyCheck} data-offline="check" data-row={k}>
          <input type="hidden" name="ok" value="0" />
          <input type="hidden" name="back" value={back} />
          <label htmlFor={`${k}-n`}>Ce qui ne va pas</label>
          <input id={`${k}-n`} name="notes" placeholder="ex. tenue de travail sale, étiquettes sans DLC" required />
          <Author id={`${k}-a2`} />
          <button className="btn ghost" type="submit">Enregistrer l&apos;anomalie</button>
        </form>
      </details>
    </Row>
  );
}

/** Mesure de contrôle d'un instrument (formulaire sur la page Mesures) */
export function InstrumentRow({ i }: { i: InstrumentDue }) {
  const doneToday = !!i.last && i.last.startsWith(today());
  const state: State = i.status === "a_regler" ? "bad" : doneToday ? "done" : i.due ? "todo" : "none";
  const freq = i.frequency === "utilisation" ? "avant chaque série de mesures" : "chaque mois";
  return (
    <Link href="/mesures" className={`rl ${state}`}>
      <Head state={state} title={i.name} meta={`Mesure de contrôle · ${freq}${i.last ? ` · dernier : ${fr(i.last.slice(0, 10))}` : ""}`} />
    </Link>
  );
}

/** Analyse prévue au plan (formulaire sur la page Analyses) */
export function AnalysisRow({ a }: { a: AnalysisDue }) {
  const state: State = a.left === 0 ? "done" : "todo";
  const period = a.every_months > 1 ? `sur ${a.every_months} mois` : "ce mois";
  return (
    <Link href="/analyses" className={`rl ${state}`}>
      <Head state={state} title={a.label} meta={a.left === 0 ? `Analyse · faite ${period}` : `Analyse · ${a.left} prélèvement${a.left > 1 ? "s" : ""} à faire ${period}`} />
    </Link>
  );
}
