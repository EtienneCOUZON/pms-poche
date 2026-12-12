import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, num } from "@/lib/dates";
import { INSTRUMENT_KINDS } from "@/lib/ref";
import { addInstrument, archiveInstrument, checkInstrument } from "@/app/actions/plan";
import { instrumentsToday } from "@/lib/tasks";
import { Author, Back, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";
import TempInput from "@/components/TempInput";

type Chk = { id: number; instrument: string; gap: number; ok: number; author: string; created_at: string; cancelled_at: string | null; cancel_reason: string | null; cancelled_by: string };

/** Mesures de contrôle : vérifier que les instruments mesurent juste (thermomètres comparés à une sonde, pH-mètre étalonné) */
export default async function Mesures({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const ins = await instrumentsToday(s.uid);
  const hist = await all<Chk>(
    `SELECT c.id, i.name AS instrument, c.gap, c.ok, c.author, c.created_at, c.cancelled_at, c.cancel_reason, c.cancelled_by
     FROM instrument_checks c JOIN instruments i ON i.id = c.instrument_id WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 20`,
    [s.uid],
  );
  return (
    <>
      <Back href="/" label="Mes relevés" />
      <h1>Mesure de contrôle</h1>
      <p className="sub">Vérifiez que vos instruments mesurent juste. L&apos;heure et votre nom s&apos;enregistrent tout seuls.</p>
      <Flash {...m} />

      {ins.length === 0 && (
        <section className="card"><p className="meta">Aucun instrument. Ajoutez vos thermomètres et votre pH-mètre ci-dessous.</p></section>
      )}

      {ins.map((i) => (
        <section key={i.id} className="card">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span>
              <b>{i.name}</b>
              <div className="meta">
                Tolérance ± {num(i.tolerance)}{i.kind === "phmetre" ? "" : " °C"} · {i.frequency === "utilisation" ? "avant chaque série de mesures" : "chaque mois"}
                {i.last ? ` · dernier contrôle ${fr(i.last.slice(0, 10))}` : ""}
              </div>
            </span>
            <span className={i.status === "a_regler" ? "pill bad" : i.due ? "pill todo" : "pill"}>{i.status === "a_regler" ? "À régler" : i.due ? "À faire" : "Juste"}</span>
          </div>
          <details style={{ marginTop: 10 }} open={i.due}>
            <summary>Contrôler maintenant</summary>
            <form action={checkInstrument}>
              <input type="hidden" name="instrument_id" value={i.id} />
              {i.kind === "phmetre" ? (
                <div className="row">
                  <div><label htmlFor={`r7-${i.id}`}>Lu dans le tampon pH 7</label><input id={`r7-${i.id}`} name="read_7" inputMode="decimal" required /></div>
                  <div><label htmlFor={`r4-${i.id}`}>Lu dans le tampon pH 4</label><input id={`r4-${i.id}`} name="read_4" inputMode="decimal" required /></div>
                </div>
              ) : (
                <div className="row">
                  <div><label htmlFor={`rd-${i.id}`}>Affiché par l&apos;instrument</label><TempInput id={`rd-${i.id}`} name="reading" required /></div>
                  <div><label htmlFor={`rf-${i.id}`}>Sonde de référence</label><TempInput id={`rf-${i.id}`} name="reference" required /></div>
                </div>
              )}
              <Author id={`au-${i.id}`} />
              <p className="hint">Écart hors tolérance : l&apos;instrument est noté « à régler » et une non-conformité s&apos;ouvre.</p>
              <button className="btn" type="submit">Enregistrer la mesure</button>
            </form>
          </details>
          <form action={archiveInstrument} style={{ marginTop: 6 }}>
            <input type="hidden" name="id" value={i.id} />
            <button className="linkbtn" type="submit">Retirer cet instrument</button>
          </form>
        </section>
      ))}

      <section className="card">
        <h2>Ajouter un instrument</h2>
        <form action={addInstrument}>
          <label htmlFor="iname">Nom</label>
          <input id="iname" name="name" placeholder="ex. Thermomètre cave d'affinage" required />
          <div className="row">
            <div>
              <label htmlFor="ikind">Type</label>
              <select id="ikind" name="kind" defaultValue="thermometre">
                {Object.entries(INSTRUMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="itol">Tolérance ±</label>
              <input id="itol" name="tolerance" inputMode="decimal" defaultValue="1" required />
            </div>
          </div>
          <button className="btn" type="submit">Ajouter</button>
        </form>
      </section>

      {hist.length > 0 && (
        <section className="card">
          <h2>Derniers contrôles</h2>
          <ul className="list">
            {hist.map((h) => (
              <li key={h.id} className="block">
                <div className={h.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span><b>{h.instrument}</b><div className="meta">{fr(h.created_at)}{h.author ? ` · ${h.author}` : ""} · écart {num(h.gap)}</div></span>
                  <span className={h.ok ? "pill" : "pill bad"}>{h.ok ? "Juste" : "À régler"}</span>
                </div>
                <CancelledNote at={h.cancelled_at} reason={h.cancel_reason} by={h.cancelled_by} />
                {!h.cancelled_at && <CancelForm table="instrument_checks" id={h.id} back="/mesures" />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
