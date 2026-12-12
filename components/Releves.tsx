import Link from "next/link";
import { addCleaning, addControlRecord, addReading } from "@/app/actions/saisies";
import { Author } from "@/components/ui";
import TempField from "@/components/TempField";
import { fr, num, today } from "@/lib/dates";
import { FREQUENCES } from "@/lib/ref";
import type { Eq, PlanLine } from "@/lib/today";
import type { InstrumentDue } from "@/lib/tasks";
import type { AnalysisTodo, ResultWait } from "@/lib/analyses";
import { CONTROL_FREQ, type Control, type RecordKind } from "@/lib/controles";
import TempInput from "@/components/TempInput";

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

/** Catégorie affichée au-dessus du titre (sur « Mes relevés », où les relevés de toutes sortes sont mélangés) */
export const CAT = {
  temperature: "Maîtrise des températures",
  nettoyage: "Nettoyage et désinfection",
  maintenance: "Maintenance",
  nuisibles: "Gestion des nuisibles",
  analyse: "Contrôle et analyse",
  autre: "Autre",
} as const;

function Head({ state, title, meta, cat }: { state: State; title: string; meta: React.ReactNode; cat?: string }) {
  return (
    <>
      <Dot state={state} />
      <span className="tx">
        {cat && <span className="cat">{cat}</span>}
        <b>{title}</b>
        <span className="meta">{meta}</span>
        <span className="q">Noté hors ligne · envoi au retour du réseau</span>
      </span>
      <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </>
  );
}

function Row({ k, state, title, meta, cat, open, children }: { k: string; state: State; title: string; meta: React.ReactNode; cat?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className={`rl ${state}`} id={k} data-row={k} open={open}>
      <summary><Head state={state} title={title} meta={meta} cat={cat} /></summary>
      <div className="rl-body">{children}</div>
    </details>
  );
}

/** Température d'une enceinte */
export function TempRow({ e, back, open, cat }: { e: Eq; back: string; open?: boolean; cat?: boolean }) {
  const k = `t-${e.id}`;
  const state: State = e.value === null ? "todo" : e.conform ? "done" : "bad";
  const limits = `${num(e.min_temp)} à ${num(e.max_temp)} °C`;
  return (
    <Row
      k={k}
      state={state}
      title={e.name}
      cat={cat ? CAT.temperature : undefined}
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

/** Conforme / Non conforme : à cocher pour chaque relevé. Non conforme = remarque obligatoire, non-conformité ouverte. */
export function Conform({ id }: { id: string }) {
  return (
    <>
      <div className="seg conform" style={{ marginTop: 4 }}>
        <label><input type="radio" name="conform" value="oui" defaultChecked /> Conforme</label>
        <label className="no"><input type="radio" name="conform" value="non" /> Non conforme</label>
      </div>
      <label htmlFor={`${id}-n`}>Remarque</label>
      <input id={`${id}-n`} name="notes" placeholder="facultatif si conforme" />
    </>
  );
}

/** Une ligne du plan de nettoyage */
export function CleanRow({ p, back, open, cat }: { p: PlanLine; back: string; open?: boolean; cat?: boolean }) {
  const k = `c-${p.id}`;
  const doneToday = !!p.last && p.last.startsWith(today());
  const state: State = doneToday ? "done" : p.due ? "todo" : "none";
  const when = doneToday ? `Fait à ${p.last!.slice(11)}` : p.last ? `Dernier : ${fr(p.last.slice(0, 10))}` : "Jamais fait";
  return (
    <Row k={k} state={state} title={p.zone} open={open} cat={cat ? CAT.nettoyage : undefined} meta={`${FREQUENCES[p.frequency] ?? "Nettoyage"} · ${when}`}>
      <form action={addCleaning} data-offline="cleaning" data-row={k}>
        <input type="hidden" name="plan_id" value={p.id} />
        <input type="hidden" name="back" value={back} />
        {p.product && <p className="hint" style={{ marginTop: 0 }}>{p.product}</p>}
        <Conform id={k} />
        <Author id={`${k}-a`} />
        <button className="btn" type="submit">Enregistrer</button>
      </form>
    </Row>
  );
}

/** Mesure de contrôle d'un instrument (formulaire sur la page Mesures) */
export function InstrumentRow({ i, cat }: { i: InstrumentDue; cat?: boolean }) {
  const doneToday = !!i.last && i.last.startsWith(today());
  const state: State = i.status === "a_regler" ? "bad" : doneToday ? "done" : i.due ? "todo" : "none";
  const freq = i.frequency === "utilisation" ? "avant chaque série de mesures" : "chaque mois";
  return (
    <Link href="/mesures" className={`rl ${state}`}>
      <Head state={state} cat={cat ? CAT.analyse : undefined} title={i.name} meta={`Mesure de contrôle · ${freq}${i.last ? ` · dernier : ${fr(i.last.slice(0, 10))}` : ""}`} />
    </Link>
  );
}

/** Analyse prévue au plan : ses prélèvements, à valider un par un */
export function AnalysisRow({ a, cat }: { a: AnalysisTodo; cat?: boolean }) {
  const meta = a.done > 0
    ? `Prélèvements : ${a.done} sur ${a.total} validé${a.done > 1 ? "s" : ""}`
    : `${a.total} prélèvement${a.total > 1 ? "s" : ""} à faire`;
  return (
    <Link href={`/analyses/prelevements/${a.id}`} className="rl todo">
      <Head state="todo" cat={cat ? CAT.analyse : undefined} title={a.label} meta={meta} />
    </Link>
  );
}

/** Prélèvements faits : résultat de l'analyse attendu */
export function ResultRow({ r, cat }: { r: ResultWait; cat?: boolean }) {
  return (
    <Link href={`/analyses/resultat/${r.id}`} className="rl none">
      <Head state="none" cat={cat ? CAT.analyse : undefined} title={r.label} meta={`Résultat de l'analyse attendu · prélevé le ${fr(r.sent_on)}`} />
    </Link>
  );
}

/** Un contrôle prévu au plan (maintenance, nuisibles, autre) */
export function ControlRow({ c, back, cat }: { c: Control; back: string; cat?: boolean }) {
  const k = `k-${c.id}`;
  const doneToday = !!c.last && c.last.startsWith(today());
  const state: State = doneToday ? (c.last_conform ? "done" : "bad") : c.due ? "todo" : "none";
  const when = c.next_on ? `Passage le ${fr(c.next_on)}` : CONTROL_FREQ[c.frequency] ?? "";
  const last = doneToday ? `Fait à ${c.last!.slice(11)}` : c.last ? `Dernier : ${fr(c.last.slice(0, 10))}` : "Jamais fait";
  return (
    <Row k={k} state={state} title={c.label} cat={cat ? CAT[c.kind] : undefined} meta={`${when} · ${last}`}>
      <form action={addControlRecord} data-offline="control" data-row={k}>
        <input type="hidden" name="control_id" value={c.id} />
        <input type="hidden" name="back" value={back} />
        {c.notes && <p className="hint" style={{ marginTop: 0 }}>{c.notes}</p>}
        <Conform id={k} />
        {c.kind === "maintenance" && <Proof id={k} />}
        <Author id={`${k}-a`} />
        <button className="btn" type="submit">Enregistrer</button>
      </form>
    </Row>
  );
}

function Proof({ id }: { id: string }) {
  return (
    <>
      <label htmlFor={`${id}-p`}>Preuve de passage</label>
      <input id={`${id}-p`} name="proof" placeholder="ex. rapport n° 2412, facture" />
      <p className="hint">Conservez la preuve de passage (rapport ou facture).</p>
    </>
  );
}

const PLACEHOLDERS: Record<RecordKind, string> = {
  temperature: "ex. Température à cœur, vitrine du marché",
  nettoyage: "ex. Murs de la fromagerie",
  maintenance: "ex. Révision de la chambre froide",
  nuisibles: "ex. Contrôle des pièges",
  analyse: "ex. Contrôle de l'eau",
  autre: "ex. Contrôle des étiquettes",
};

/** Gros bouton « Ajouter un relevé » : un relevé ponctuel, hors plan */
export function AddRecord({ kind, back }: { kind: RecordKind; back: string }) {
  const k = `n-${kind}`;
  return (
    <details className="addrl">
      <summary className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </span>
        <span className="tx"><b>Ajouter un relevé</b></span>
      </summary>
      <form action={addControlRecord} data-offline="control" className="card">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="back" value={back} />
        <label htmlFor={`${k}-l`}>Intitulé</label>
        <input id={`${k}-l`} name="label" placeholder={PLACEHOLDERS[kind]} required />
        {kind === "temperature" && (
          <>
            <label htmlFor={`${k}-v`}>Température (°C)</label>
            <TempInput id={`${k}-v`} name="value" placeholder="ex. 3,5" />
          </>
        )}
        <Conform id={k} />
        {kind === "maintenance" && <Proof id={k} />}
        <Author id={`${k}-a`} />
        <button className="btn" type="submit">Enregistrer</button>
      </form>
    </details>
  );
}
