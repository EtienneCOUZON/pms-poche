import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { addDays, fr, num, today } from "@/lib/dates";
import { DECISIONS, FATES, FILIERES, SOURCES, STATUTS } from "@/lib/ref";
import PrintButton from "@/components/PrintButton";
import { pausesBetween, pauseSpan } from "@/lib/inactivite";

const isoOk = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
type C = { cancelled_at: string | null; cancel_reason: string | null };

function Cancel({ r }: { r: C }) {
  return r.cancelled_at ? <div style={{ color: "var(--red)", fontSize: 12 }}>Annulé le {fr(r.cancelled_at)} : {r.cancel_reason}</div> : null;
}
const cls = (r: C, bad = false) => (r.cancelled_at ? "cancelled" : bad ? "bad" : undefined);

export default async function Registre({ searchParams }: { searchParams: Promise<{ du?: string; au?: string }> }) {
  const s = await requireUser();
  const p = await searchParams;
  const au = isoOk(p.au) ?? today();
  const du = isoOk(p.du) ?? addDays(au, -30);
  const end = `${au} 23:59`;
  const A = [s.uid, du, end];

  const [u, receptions, batches, checks, inputs, readings, cleanings, dailies, sales, ncs, analyses] = await Promise.all([
    one<{ farm_name: string; address: string; filieres: string; statut: string; agrement: string; responsable: string }>("SELECT * FROM users WHERE id = ?", [s.uid]),
    all<C & { id: number; created_at: string; supplier: string; product: string; lot: string; dlc: string; temp: number | null; visual_ok: number; decision: string; author: string }>(
      `SELECT r.*, su.name AS supplier FROM receptions r JOIN suppliers su ON su.id = r.supplier_id WHERE r.user_id = ? AND r.created_at BETWEEN ? AND ? ORDER BY r.created_at`, A),
    all<C & { id: number; code: string; name: string; made_on: string; dlc: string; quantity: string; raw_lots: string; author: string }>(
      `SELECT b.*, r.name FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.user_id = ? AND b.made_on BETWEEN ? AND ? ORDER BY b.made_on, b.code`, [s.uid, du, au]),
    all<{ batch_id: number; name: string; unit: string; value: number; conform: number }>(
      `SELECT bc.batch_id, bc.name, bc.unit, bc.value, bc.conform FROM batch_checks bc JOIN batches b ON b.id = bc.batch_id WHERE bc.user_id = ? AND b.made_on BETWEEN ? AND ?`, [s.uid, du, au]),
    all<{ batch_id: number; product: string; lot: string }>(
      `SELECT bi.batch_id, re.product, re.lot FROM batch_inputs bi JOIN receptions re ON re.id = bi.reception_id JOIN batches b ON b.id = bi.batch_id WHERE bi.user_id = ? AND b.made_on BETWEEN ? AND ?`, [s.uid, du, au]),
    all<C & { name: string; value: number; min_temp: number; max_temp: number; conform: number; action: string; author: string; created_at: string }>(
      `SELECT e.name, r.value, e.min_temp, e.max_temp, r.conform, r.action, r.author, r.created_at, r.cancelled_at, r.cancel_reason FROM readings r JOIN equipment e ON e.id = r.equipment_id WHERE r.user_id = ? AND r.created_at BETWEEN ? AND ? ORDER BY r.created_at`, A),
    all<C & { zone: string; notes: string; author: string; created_at: string }>(
      `SELECT zone, notes, author, created_at, cancelled_at, cancel_reason FROM cleanings WHERE user_id = ? AND created_at BETWEEN ? AND ? ORDER BY created_at`, A),
    all<C & { ok: number; notes: string; author: string; created_at: string }>(
      `SELECT ok, notes, author, created_at, cancelled_at, cancel_reason FROM daily_checks WHERE user_id = ? AND created_at BETWEEN ? AND ? ORDER BY created_at`, A),
    all<C & { sold_on: string; code: string; product: string; client: string; quantity: string; temp: number | null }>(
      `SELECT sa.sold_on, b.code, r.name AS product, c.name AS client, sa.quantity, sa.temp, sa.cancelled_at, sa.cancel_reason
       FROM sales sa JOIN batches b ON b.id = sa.batch_id JOIN recipes r ON r.id = b.recipe_id JOIN clients c ON c.id = sa.client_id
       WHERE sa.user_id = ? AND sa.sold_on BETWEEN ? AND ? ORDER BY sa.sold_on`, [s.uid, du, au]),
    all<{ id: number; source: string; description: string; batch_codes: string; action: string; product_fate: string; ddpp: string; created_at: string; closed_at: string | null }>(
      `SELECT * FROM nonconformities WHERE user_id = ? AND created_at BETWEEN ? AND ? ORDER BY created_at`, A),
    all<C & { sampled_on: string; target: string; batch_code: string; germ: string; result: string; conform: number; lab: string; report_ref: string }>(
      `SELECT * FROM analyses WHERE user_id = ? AND sampled_on BETWEEN ? AND ? ORDER BY sampled_on`, [s.uid, du, au]),
  ]);
  const user = u!;
  const pauses = await pausesBetween(s.uid, du, au);
  const live = <T extends C>(x: T[]) => x.filter((r) => !r.cancelled_at);
  const badReadings = live(readings).filter((r) => !r.conform).length;
  const openNC = ncs.filter((n) => !n.closed_at).length;

  return (
    <>
      <div className="print-only">
        <h1>Registre PMS – {user.farm_name}</h1>
        <p>Période du {fr(du)} au {fr(au)} · édité le {fr(today())}</p>
      </div>
      <div className="no-print">
        <h1>Registre de contrôle</h1>
        <p className="sub">Tout votre PMS sur une période, rangé dans l&apos;ordre de la grille d&apos;inspection. À montrer à la DDPP, imprimer ou enregistrer en PDF.</p>
        <form className="card" action="/controle">
          <div className="row">
            <div>
              <label htmlFor="du">Du</label>
              <input id="du" name="du" type="date" defaultValue={du} />
            </div>
            <div>
              <label htmlFor="au">Au</label>
              <input id="au" name="au" type="date" defaultValue={au} />
            </div>
          </div>
          <button className="btn ghost" type="submit">Afficher la période</button>
        </form>
      </div>

      <section className="card">
        <div className="stats">
          <div className="stat"><b>{live(batches).length}</b><span>lots fabriqués</span></div>
          <div className="stat"><b>{live(readings).length}</b><span>relevés de température{badReadings ? ` (${badReadings} hors limites)` : ""}</span></div>
          <div className="stat"><b>{live(cleanings).length}</b><span>nettoyages</span></div>
          <div className="stat"><b>{ncs.length}</b><span>non-conformités{openNC ? ` (${openNC} ouvertes)` : ", toutes clôturées"}</span></div>
          {pauses.length > 0 && <div className="stat"><b>{pauses.length}</b><span>période{pauses.length > 1 ? "s" : ""} sans activité</span></div>}
        </div>
      </section>

      <section className="card">
        <h2>A · Établissement</h2>
        <table>
          <tbody>
            <tr><th>Atelier</th><td>{user.farm_name}<div style={{ whiteSpace: "pre-line" }}>{user.address}</div></td></tr>
            <tr><th>Statut</th><td>{STATUTS[user.statut]}{user.agrement ? ` · n° ${user.agrement}` : ""}</td></tr>
            <tr><th>Filières</th><td>{user.filieres.split(",").filter(Boolean).map((f) => FILIERES[f]).join(", ") || "—"}</td></tr>
            <tr><th>Responsable PMS</th><td>{user.responsable || "—"}</td></tr>
          </tbody>
        </table>
      </section>

      {pauses.length > 0 && (
        <section className="card">
          <h2>Périodes sans activité déclarées</h2>
          <p className="meta" style={{ marginTop: -4 }}>Aucune production ni relevé attendu pendant ces périodes : l&apos;absence de relevés est normale.</p>
          <table>
            <thead><tr><th>Période</th><th>Motif</th><th>Déclarée par</th></tr></thead>
            <tbody>{pauses.map((p) => (
              <tr key={p.id}>
                <td>{pauseSpan(p).replace(/^./, (c) => c.toUpperCase())}</td><td>{p.reason}</td>
                <td>{p.author}{p.author ? ", " : ""}le {fr(p.created_at)}</td>
              </tr>))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2>C · Réceptions des matières premières</h2>
        {receptions.length === 0 ? <p className="meta">Aucune sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Fournisseur</th><th>Produit</th><th>Lot / DLC</th><th>T°</th><th>Décision</th><th>Par</th></tr></thead>
            <tbody>{receptions.map((r) => (
              <tr key={r.id} className={cls(r, r.decision !== "accepte" || !r.visual_ok)}>
                <td>{fr(r.created_at)}</td><td>{r.supplier}</td><td>{r.product}<Cancel r={r} /></td><td>{r.lot}{r.dlc ? ` / ${r.dlc}` : ""}</td>
                <td>{r.temp !== null ? num(r.temp) : ""}</td><td>{DECISIONS[r.decision]}</td><td>{r.author}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>C · Fabrications et points surveillés</h2>
        {batches.length === 0 ? <p className="meta">Aucune sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Lot</th><th>Produit</th><th>Fabr. / DLC</th><th>Points surveillés</th><th>Matières premières</th><th>Par</th></tr></thead>
            <tbody>{batches.map((b) => {
              const bc = checks.filter((c) => c.batch_id === b.id);
              const bi = inputs.filter((x) => x.batch_id === b.id);
              return (
                <tr key={b.id} className={cls(b, bc.some((c) => !c.conform))}>
                  <td><b>{b.code}</b>{b.quantity ? <div className="meta">{b.quantity}</div> : null}<Cancel r={b} /></td>
                  <td>{b.name}</td><td>{fr(b.made_on)}<br />{fr(b.dlc)}</td>
                  <td>{bc.map((c, i) => <div key={i}>{c.name} : {num(c.value)} {c.unit}{c.conform ? "" : " ⚠"}</div>)}</td>
                  <td style={{ whiteSpace: "pre-line" }}>{[...bi.map((x) => `${x.product}${x.lot ? ` (${x.lot})` : ""}`), b.raw_lots].filter(Boolean).join("\n")}</td>
                  <td>{b.author}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>C · Températures</h2>
        {readings.length === 0 ? <p className="meta">Aucun relevé sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Enceinte</th><th>T °C</th><th>Limites</th><th>Action corrective</th><th>Par</th></tr></thead>
            <tbody>{readings.map((r, i) => (
              <tr key={i} className={cls(r, !r.conform)}>
                <td>{fr(r.created_at)}</td><td>{r.name}<Cancel r={r} /></td><td><b>{num(r.value)}</b></td>
                <td>{num(r.min_temp)} / {num(r.max_temp)}</td><td>{r.conform ? "Conforme" : r.action}</td><td>{r.author}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>B · Nettoyage et désinfection</h2>
        {cleanings.length === 0 ? <p className="meta">Aucun nettoyage sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Zone</th><th>Remarque</th><th>Par</th></tr></thead>
            <tbody>{cleanings.map((c, i) => (
              <tr key={i} className={cls(c)}><td>{fr(c.created_at)}</td><td>{c.zone}<Cancel r={c} /></td><td>{c.notes}</td><td>{c.author}</td></tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>F · Contrôles visuels quotidiens</h2>
        {dailies.length === 0 ? <p className="meta">Aucun sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Résultat</th><th>Par</th></tr></thead>
            <tbody>{dailies.map((c, i) => (
              <tr key={i} className={cls(c, !c.ok)}><td>{fr(c.created_at)}</td><td>{c.ok ? "RAS" : `Anomalie : ${c.notes}`}<Cancel r={c} /></td><td>{c.author}</td></tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>D · Traçabilité aval (ventes)</h2>
        {sales.length === 0 ? <p className="meta">Aucune vente sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Lot</th><th>Produit</th><th>Client</th><th>Quantité</th></tr></thead>
            <tbody>{sales.map((x, i) => (
              <tr key={i} className={cls(x)}><td>{fr(x.sold_on)}</td><td><b>{x.code}</b></td><td>{x.product}</td><td>{x.client}<Cancel r={x} /></td><td>{x.quantity}</td></tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>D · Non-conformités et actions correctives</h2>
        {ncs.length === 0 ? <p className="meta">Aucune sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Date</th><th>Origine</th><th>Description</th><th>Action</th><th>Produit</th><th>DDPP</th><th>État</th></tr></thead>
            <tbody>{ncs.map((n) => (
              <tr key={n.id} className={n.closed_at ? undefined : "bad"}>
                <td>{fr(n.created_at)}</td><td>{SOURCES[n.source]}</td><td>{n.description}</td><td>{n.action}</td>
                <td>{FATES[n.product_fate] ?? ""}</td><td>{n.ddpp}</td><td>{n.closed_at ? `Clôturée le ${fr(n.closed_at)}` : "Ouverte"}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>C · Autocontrôles (analyses)</h2>
        {analyses.length === 0 ? <p className="meta">Aucune analyse sur la période.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Prélèvement</th><th>Produit / surface</th><th>Germe</th><th>Résultat</th><th>Conclusion</th><th>Labo / rapport</th></tr></thead>
            <tbody>{analyses.map((a, i) => (
              <tr key={i} className={cls(a, !a.conform)}>
                <td>{fr(a.sampled_on)}</td><td>{a.target}{a.batch_code ? ` (lot ${a.batch_code})` : ""}<Cancel r={a} /></td><td>{a.germ}</td>
                <td>{a.result}</td><td>{a.conform ? "Conforme" : "Non conforme"}</td><td>{a.lab}{a.report_ref ? ` · ${a.report_ref}` : ""}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <PrintButton label="Imprimer ou enregistrer en PDF" />
    </>
  );
}
