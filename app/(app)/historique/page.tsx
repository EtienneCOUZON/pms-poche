import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, fr, today } from "@/lib/dates";
import { registre, TYPES, type TypeKey } from "@/lib/registre";
import { Back } from "@/components/ui";

const iso = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** Registre des relevés : un tableau, une ligne par relevé (date, relevé, résultat, conforme ou non), filtrable par date. */
export default async function Registre({ searchParams }: { searchParams: Promise<{ du?: string; au?: string; type?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const d = today();
  let from = iso(sp.du) ?? addDays(d, -6);
  let to = iso(sp.au) ?? d;
  if (from > to) [from, to] = [to, from];
  const type = sp.type && sp.type in TYPES ? (sp.type as TypeKey) : "";

  const rows = (await registre(s.uid, from, to)).filter((r) => !type || r.type === type);
  const active = rows.filter((r) => !r.cancelled_at);
  const bad = active.filter((r) => !r.ok).length;

  const q = (du: string, au: string) => `/historique?du=${du}&au=${au}${type ? `&type=${type}` : ""}`;
  const presets = [
    { t: "Aujourd'hui", du: d, au: d },
    { t: "7 jours", du: addDays(d, -6), au: d },
    { t: "30 jours", du: addDays(d, -29), au: d },
    { t: "Ce mois", du: `${d.slice(0, 8)}01`, au: d },
  ];

  return (
    <>
      <Back href="/" label="Relevés du jour" />
      <h1>Registre des relevés</h1>
      <p className="print-only">Du {fr(from)} au {fr(to)}{type ? ` · ${TYPES[type]}` : ""}</p>

      <form className="filters no-print" method="get" action="/historique">
        <div className="seglist" aria-label="Période">
          {presets.map((p) => (
            <Link key={p.t} href={q(p.du, p.au)} className={p.du === from && p.au === to ? "on" : ""}>{p.t}</Link>
          ))}
        </div>
        <div className="frow">
          <div>
            <label htmlFor="du">Du</label>
            <input id="du" type="date" name="du" defaultValue={from} max={d} />
          </div>
          <div>
            <label htmlFor="au">Au</label>
            <input id="au" type="date" name="au" defaultValue={to} max={d} />
          </div>
        </div>
        <div className="frow">
          <div>
            <label htmlFor="type">Relevé</label>
            <select id="type" name="type" defaultValue={type}>
              <option value="">Tous les relevés</option>
              {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <button className="btn small" type="submit">Afficher</button>
          </div>
        </div>
      </form>

      <p className="meta reg-count">
        {active.length} relevé{active.length > 1 ? "s" : ""}
        {bad > 0 ? <> · <span style={{ color: "var(--red)", fontWeight: 700 }}>{bad} non conforme{bad > 1 ? "s" : ""}</span></> : active.length > 0 ? " · tous conformes" : ""}
      </p>

      {rows.length === 0 ? (
        <section className="card"><p className="meta">Aucun relevé sur cette période.</p></section>
      ) : (
        <div className="xl-wrap">
          <table className="xl">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Relevé</th>
                <th scope="col">Résultat</th>
                <th scope="col" className="c" aria-label="Conforme">OK</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.table}-${r.id}`} className={r.cancelled_at ? "x" : r.ok ? "" : "ko"}>
                  <td className="dt">
                    <Link href={`/historique/saisie?t=${r.table}&id=${r.id}`}>
                      {fr(r.ts.slice(0, 10)).slice(0, 5)}<small>{r.ts.slice(11)}</small>
                    </Link>
                  </td>
                  <td>
                    <Link href={`/historique/saisie?t=${r.table}&id=${r.id}`}>
                      <b>{r.name}</b>
                      <small>{TYPES[r.type]}{r.author ? ` · ${r.author}` : ""}</small>
                    </Link>
                  </td>
                  <td className="val">{r.value}</td>
                  <td className="c">
                    {r.cancelled_at ? <span className="st x" title="Annulé">Annulé</span> : r.ok ? <span className="st ok" aria-label="Conforme">✓</span> : <span className="st ko" aria-label="Non conforme">✗</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="hint no-print">Touchez une ligne pour voir le détail, ou annuler une saisie faite par erreur (elle reste visible, barrée).</p>
      <div className="no-print" style={{ marginTop: 6 }}>
        <a href={`/api/registre?du=${from}&au=${to}${type ? `&type=${type}` : ""}`} className="btn" download>
          Télécharger le registre
        </a>
        <p className="hint" style={{ textAlign: "center" }}>Fichier tableur (CSV), s&apos;ouvre avec Excel ou Numbers.</p>
      </div>
    </>
  );
}
