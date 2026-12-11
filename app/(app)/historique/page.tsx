import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { addDays, fr, num, today } from "@/lib/dates";
import type { Cancellable } from "@/lib/db";
import { CancelForm, CancelledNote } from "@/components/ui";

type Entry = {
  ts: string; type: string; title: string; sub: string; pill?: string; bad?: boolean;
  table?: Cancellable; id: number; href?: string; cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string;
};
type C = { cancelled_at: string | null; cancel_reason: string | null; cancelled_by?: string };

const FILTERS: Record<string, string> = { tout: "Tout", temperature: "Températures", nettoyage: "Nettoyage", mesure: "Mesures de contrôle", nc: "Non-conformités", analyse: "Analyses", lot: "Lots" };

/** Registre · liste : toutes les saisies avec l'heure et l'auteur. Une saisie se supprime avec un motif et reste visible, barrée. */
export default async function Historique({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const filter = sp.t && sp.t in FILTERS ? sp.t : "tout";
  const since = `${addDays(today(), -30)} 00:00`;
  const A = [s.uid, since];
  const [readings, cleanings, checks, ncs, analyses, batches] = await Promise.all([
    all<C & { id: number; name: string; value: number; conform: number; author: string; created_at: string }>(
      `SELECT r.id, e.name, r.value, r.conform, r.author, r.created_at, r.cancelled_at, r.cancel_reason, r.cancelled_by FROM readings r JOIN equipment e ON e.id = r.equipment_id WHERE r.user_id = ? AND r.created_at >= ?`, A),
    all<C & { id: number; zone: string; author: string; created_at: string }>(
      `SELECT id, zone, author, created_at, cancelled_at, cancel_reason, cancelled_by FROM cleanings WHERE user_id = ? AND created_at >= ?`, A),
    all<C & { id: number; name: string; gap: number; ok: number; author: string; created_at: string }>(
      `SELECT c.id, i.name, c.gap, c.ok, c.author, c.created_at, c.cancelled_at, c.cancel_reason, c.cancelled_by FROM instrument_checks c JOIN instruments i ON i.id = c.instrument_id WHERE c.user_id = ? AND c.created_at >= ?`, A),
    all<{ id: number; description: string; level: number; closed_at: string | null; author: string; created_at: string }>(
      `SELECT id, description, level, closed_at, author, created_at FROM nonconformities WHERE user_id = ? AND created_at >= ?`, A),
    all<C & { id: number; germ: string; target: string; conform: number; author: string; created_at: string }>(
      `SELECT id, germ, target, conform, author, created_at, cancelled_at, cancel_reason, cancelled_by FROM analyses WHERE user_id = ? AND created_at >= ?`, A),
    all<C & { id: number; code: string; name: string; author: string; created_at: string }>(
      `SELECT b.id, b.code, r.name, b.author, b.created_at, b.cancelled_at, b.cancel_reason, b.cancelled_by FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.user_id = ? AND b.created_at >= ?`, A),
  ]);
  const by = (a: string) => (a ? ` · ${a}` : "");
  const all2: Entry[] = [
    ...readings.map((r): Entry => ({ ts: r.created_at, type: "temperature", title: r.name, sub: `Température · ${r.created_at.slice(11)}${by(r.author)}`, pill: `${num(r.value)} °C`, bad: !r.conform, table: "readings", id: r.id, cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason, cancelled_by: r.cancelled_by ?? "" })),
    ...cleanings.map((r): Entry => ({ ts: r.created_at, type: "nettoyage", title: r.zone, sub: `Nettoyage · ${r.created_at.slice(11)}${by(r.author)}`, pill: "Fait", table: "cleanings", id: r.id, cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason, cancelled_by: r.cancelled_by ?? "" })),
    ...checks.map((r): Entry => ({ ts: r.created_at, type: "mesure", title: r.name, sub: `Mesure de contrôle · ${r.created_at.slice(11)}${by(r.author)} · écart ${num(r.gap)}`, pill: r.ok ? "Juste" : "À régler", bad: !r.ok, table: "instrument_checks", id: r.id, cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason, cancelled_by: r.cancelled_by ?? "" })),
    ...ncs.map((r): Entry => ({ ts: r.created_at, type: "nc", title: r.description, sub: `Non-conformité · ${r.created_at.slice(11)}${by(r.author)}`, pill: `Niveau ${r.level}`, bad: !r.closed_at, id: r.id, href: `/non-conformites/${r.id}`, cancelled_at: null, cancel_reason: null, cancelled_by: "" })),
    ...analyses.map((r): Entry => ({ ts: r.created_at, type: "analyse", title: `${r.germ} · ${r.target}`, sub: `Analyse · ${r.created_at.slice(11)}${by(r.author)}`, pill: r.conform ? "Conforme" : "Non conforme", bad: !r.conform, table: "analyses", id: r.id, cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason, cancelled_by: r.cancelled_by ?? "" })),
    ...batches.map((r): Entry => ({ ts: r.created_at, type: "lot", title: `Lot ${r.code}`, sub: `Fabrication · ${r.created_at.slice(11)}${by(r.author)} · ${r.name}`, pill: "Lot", id: r.id, href: `/lots/${r.id}`, table: "batches", cancelled_at: r.cancelled_at, cancel_reason: r.cancel_reason, cancelled_by: r.cancelled_by ?? "" })),
  ]
    .filter((e) => filter === "tout" || e.type === filter)
    .sort((a, b) => (a.ts < b.ts ? 1 : -1));

  const days = [...new Set(all2.map((e) => e.ts.slice(0, 10)))];
  const label = (d: string) => (d === today() ? "Aujourd'hui" : d === addDays(today(), -1) ? "Hier" : fr(d));

  return (
    <>
      <Link href="/" className="back-link">← Mes relevés</Link>
      <h1>Registre</h1>
      <p className="sub">Toutes les saisies, avec l&apos;heure et l&apos;auteur (30 derniers jours).</p>
      <div className="seglist" aria-label="Affichage"><Link href="/historique" className="on">Liste</Link><Link href="/historique/tableaux">Tableaux</Link></div>
      <div className="seglist" aria-label="Filtre">
        {Object.entries(FILTERS).map(([k, v]) => <Link key={k} href={`/historique?t=${k}`} className={k === filter ? "on" : ""}>{v}</Link>)}
      </div>
      {days.length === 0 && <section className="card"><p className="meta">Aucune saisie pour ce filtre.</p></section>}
      {days.map((d) => (
        <section key={d} className="card">
          <h2>{label(d)}</h2>
          <ul className="list">
            {all2.filter((e) => e.ts.startsWith(d)).map((e) => (
              <li key={`${e.type}-${e.id}`} className="block">
                <div className={e.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  {e.href ? <Link href={e.href} className="rowlink"><b>{e.title}</b><div className="meta">{e.sub}</div></Link> : <span><b>{e.title}</b><div className="meta">{e.sub}</div></span>}
                  {e.pill && <span className={e.bad ? "pill bad" : "pill"}>{e.pill}</span>}
                </div>
                <CancelledNote at={e.cancelled_at} reason={e.cancel_reason} by={e.cancelled_by} />
                {!e.cancelled_at && e.table && <CancelForm table={e.table} id={e.id} back={`/historique?t=${filter}`} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
