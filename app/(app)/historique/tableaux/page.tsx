import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { addDays, fr, num, today, weekStart } from "@/lib/dates";

const isoOk = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const DOW = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];
const dayLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}`;
};

/** Registre · tableaux : les relevés de la semaine en grilles, comme les fiches papier */
export default async function Tableaux({ searchParams }: { searchParams: Promise<{ sem?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const start = weekStart(isoOk(sp.sem) ?? today());
  const end = addDays(start, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).reverse();
  const range = [s.uid, `${start} 00:00`, `${end} 23:59`];

  const [eqs, readings, plan, cleanings, instr, samples] = await Promise.all([
    all<{ id: number; name: string; min_temp: number; max_temp: number }>("SELECT id, name, min_temp, max_temp FROM equipment WHERE user_id = ? AND archived = 0 ORDER BY name", [s.uid]),
    all<{ equipment_id: number; value: number; conform: number; created_at: string }>(
      "SELECT equipment_id, value, conform, created_at FROM readings WHERE user_id = ? AND cancelled_at IS NULL AND created_at BETWEEN ? AND ? ORDER BY created_at", range),
    all<{ id: number; zone: string; frequency: string }>("SELECT id, zone, frequency FROM cleaning_plan WHERE user_id = ? AND archived = 0 ORDER BY id", [s.uid]),
    all<{ plan_id: number | null; created_at: string }>("SELECT plan_id, created_at FROM cleanings WHERE user_id = ? AND cancelled_at IS NULL AND created_at BETWEEN ? AND ?", range),
    all<{ name: string; gap: number; ok: number; created_at: string }>(
      `SELECT i.name, c.gap, c.ok, c.created_at FROM instrument_checks c JOIN instruments i ON i.id = c.instrument_id
       WHERE c.user_id = ? AND c.cancelled_at IS NULL AND c.created_at BETWEEN ? AND ? ORDER BY c.created_at DESC`, range),
    all<{ sent_on: string; target: string; status: string }>("SELECT sent_on, target, status FROM samples WHERE user_id = ? AND cancelled_at IS NULL AND sent_on BETWEEN ? AND ? ORDER BY sent_on", [s.uid, start, end]),
  ]);

  const last = (eq: number, day: string) => readings.filter((r) => r.equipment_id === eq && r.created_at.startsWith(day)).at(-1);
  const prev = `/historique/tableaux?sem=${addDays(start, -7)}`;
  const next = `/historique/tableaux?sem=${addDays(start, 7)}`;

  return (
    <>
      <Link href="/" className="back-link">← Mes relevés</Link>
      <h1>Registre</h1>
      <p className="sub">Vos relevés en tableaux, comme les fiches papier.</p>
      <div className="seglist"><Link href="/historique">Liste</Link><Link href="/historique/tableaux" className="on">Tableaux</Link></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 0 12px" }}>
        <Link href={prev} className="btn small ghost" aria-label="Semaine précédente">‹</Link>
        <b>Du {fr(start).slice(0, 5)} au {fr(end).slice(0, 5)}</b>
        <Link href={next} className="btn small ghost" aria-label="Semaine suivante">›</Link>
      </div>

      <section className="card">
        <h2>Températures (°C)</h2>
        <p className="meta" style={{ marginTop: -4 }}>Un relevé par jour et par enceinte</p>
        <div className="scroll">
          <table className="grid-reg">
            <thead><tr><th>Jour</th>{eqs.map((e) => <th key={e.id}>{e.name}<br /><span style={{ fontWeight: 500 }}>{num(e.min_temp)} / {num(e.max_temp)}</span></th>)}</tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d}>
                  <td>{dayLabel(d)}</td>
                  {eqs.map((e) => {
                    const r = last(e.id, d);
                    if (r) return <td key={e.id} className={r.conform ? "ok" : "bad"}>{num(r.value)}</td>;
                    return <td key={e.id} className={d === today() ? "todo" : ""}>{d === today() ? "à faire" : "—"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {plan.length > 0 && (
        <section className="card">
          <h2>Nettoyage</h2>
          <div className="scroll">
            <table className="grid-reg">
              <thead><tr><th>Tâche</th>{[...days].reverse().map((d) => <th key={d}>{dayLabel(d).slice(0, 1)}</th>)}</tr></thead>
              <tbody>
                {plan.map((p) => (
                  <tr key={p.id}>
                    <td>{p.zone}</td>
                    {[...days].reverse().map((d) => {
                      const done = cleanings.some((c) => c.plan_id === p.id && c.created_at.startsWith(d));
                      const missing = !done && p.frequency === "jour" && d <= today();
                      return <td key={d} className={done ? "ok" : missing ? "bad" : ""}>{done ? "✓" : missing ? "!" : ""}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Le point d&apos;exclamation signale une tâche due mais non cochée.</p>
        </section>
      )}

      {instr.length > 0 && (
        <section className="card">
          <h2>Mesures de contrôle</h2>
          <table>
            <thead><tr><th>Instrument</th><th>Date</th><th>Écart</th><th>Résultat</th></tr></thead>
            <tbody>{instr.map((i, k) => <tr key={k}><td>{i.name}</td><td>{fr(i.created_at.slice(0, 10)).slice(0, 5)}</td><td>{num(i.gap)}</td><td><span className={i.ok ? "pill" : "pill bad"}>{i.ok ? "Juste" : "À régler"}</span></td></tr>)}</tbody>
          </table>
        </section>
      )}

      {samples.length > 0 && (
        <section className="card">
          <h2>Analyses</h2>
          <table>
            <thead><tr><th>Date</th><th>Échantillon</th><th>Résultat</th></tr></thead>
            <tbody>{samples.map((a, k) => <tr key={k}><td>{fr(a.sent_on).slice(0, 5)}</td><td>{a.target}</td><td><span className={a.status === "rendu" ? "pill" : "pill todo"}>{a.status === "rendu" ? "Rendu" : "Attendu"}</span></td></tr>)}</tbody>
          </table>
        </section>
      )}

      <Link href="/controle" className="btn">Exporter le registre en PDF</Link>
    </>
  );
}
