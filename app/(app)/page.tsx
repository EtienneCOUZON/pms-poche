import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, num, today } from "@/lib/dates";
import { cleaningPlanToday, equipmentToday } from "@/lib/today";
import { addCleaning, addDailyCheck, addReading } from "@/app/actions/saisies";
import { Flash, type Msg } from "@/components/ui";

export default async function Aujourdhui({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();
  const [eqs, plan, user, check, ncs, lots] = await Promise.all([
    equipmentToday(s.uid),
    cleaningPlanToday(s.uid),
    one<{ address: string }>("SELECT address FROM users WHERE id = ?", [s.uid]),
    one<{ ok: number; notes: string; created_at: string }>(
      "SELECT ok, notes, created_at FROM daily_checks WHERE user_id = ? AND day = ? AND cancelled_at IS NULL ORDER BY id DESC LIMIT 1",
      [s.uid, d],
    ),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM nonconformities WHERE user_id = ? AND closed_at IS NULL", [s.uid]),
    all<{ id: number; code: string; name: string; dlc: string }>(
      `SELECT b.id, b.code, r.name, b.dlc FROM batches b JOIN recipes r ON r.id = b.recipe_id
       WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.id DESC LIMIT 3`,
      [s.uid],
    ),
  ]);
  const todoTemp = eqs.filter((e) => e.value === null).length;
  const due = plan.filter((p) => p.due);
  const openNC = Number(ncs?.n ?? 0);
  const left = todoTemp + due.length + (check ? 0 : 1);

  return (
    <>
      <section className="panel">
        <span className="pill">{fr(d)}</span>
        <h1>Aujourd&apos;hui</h1>
        <p>{left === 0 ? "Tout est fait pour aujourd'hui. Bravo." : `${left} chose${left > 1 ? "s" : ""} à faire aujourd'hui.`}</p>
      </section>
      <Flash {...m} />

      {!user?.address && (
        <Link href="/atelier" className="card warn" style={{ display: "block", textDecoration: "none" }}>
          <b>Complétez votre fiche atelier</b>
          <div>Adresse, statut sanitaire et responsable du PMS : ils servent aux étiquettes et au registre.</div>
        </Link>
      )}

      {openNC > 0 && (
        <Link href="/non-conformites" className="card" style={{ display: "block", textDecoration: "none", borderColor: "var(--red)" }}>
          <span className="pill bad">{openNC} non-conformité{openNC > 1 ? "s" : ""} ouverte{openNC > 1 ? "s" : ""}</span>
          <div className="meta" style={{ marginTop: 6 }}>Renseignez l&apos;action et le devenir du produit, puis clôturez.</div>
        </Link>
      )}

      <section className="card">
        <h2>Températures</h2>
        <ul className="list">
          {eqs.map((e) => (
            <li key={e.id} className="block">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                <div>
                  <b>{e.name}</b>
                  <div className="meta">
                    {num(e.min_temp)} à {num(e.max_temp)} °C{e.at ? ` · relevé à ${e.at.slice(11)}` : ""}
                  </div>
                </div>
                {e.value !== null ? (
                  <span className={e.conform ? "pill" : "pill bad"}>{num(e.value)} °C</span>
                ) : (
                  <span className="pill todo">À faire</span>
                )}
              </div>
              {e.value === null && (
                <form action={addReading} style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <input type="hidden" name="equipment_id" value={e.id} />
                  <input type="hidden" name="back" value="/" />
                  <input name="value" inputMode="decimal" placeholder="°C" aria-label={`Température ${e.name}`} required style={{ maxWidth: 100 }} />
                  <input name="author" placeholder="Prénom" aria-label="Fait par" />
                  <button className="btn small" type="submit">OK</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <Link href="/releves" className="hint" style={{ display: "inline-block" }}>Hors limites ou autre enceinte : page Relevés →</Link>
      </section>

      <section className="card">
        <h2>Nettoyage du jour</h2>
        {due.length === 0 ? (
          <p className="meta">Rien de prévu ou tout est fait.</p>
        ) : (
          <ul className="list">
            {due.map((p) => (
              <li key={p.id}>
                <span>
                  <b>{p.zone}</b>
                  <div className="meta">{p.product || "Produit non précisé"}</div>
                </span>
                <form action={addCleaning}>
                  <input type="hidden" name="plan_id" value={p.id} />
                  <input type="hidden" name="back" value="/" />
                  <button className="btn small" type="submit">Fait</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Contrôles visuels du jour</h2>
        <p className="meta" style={{ marginTop: -4 }}>Tenues propres, lavage des mains, locaux, étiquettes vérifiées.</p>
        {check ? (
          <p>
            <span className={check.ok ? "pill" : "pill bad"}>{check.ok ? "RAS" : "Anomalie signalée"}</span>{" "}
            <span className="meta">à {check.created_at.slice(11)}{check.notes ? ` · ${check.notes}` : ""}</span>
          </p>
        ) : (
          <>
            <form action={addDailyCheck}>
              <input type="hidden" name="ok" value="1" />
              <input type="hidden" name="back" value="/" />
              <button className="btn" type="submit" style={{ marginTop: 6 }}>Tout est en ordre (RAS)</button>
            </form>
            <details style={{ marginTop: 12 }}>
              <summary>Signaler une anomalie</summary>
              <form action={addDailyCheck}>
                <input type="hidden" name="ok" value="0" />
                <input type="hidden" name="back" value="/" />
                <label htmlFor="dc-notes">Ce qui ne va pas</label>
                <input id="dc-notes" name="notes" placeholder="ex. tenue de travail sale, étiquettes sans DLC" required />
                <button className="btn ghost" type="submit">Enregistrer l&apos;anomalie</button>
              </form>
            </details>
          </>
        )}
      </section>

      <section className="card">
        <h2>Derniers lots</h2>
        {lots.length === 0 ? (
          <p className="meta">Aucun lot pour l&apos;instant.</p>
        ) : (
          <ul className="list">
            {lots.map((l) => (
              <li key={l.id}>
                <Link href={`/lots/${l.id}`} className="rowlink">
                  <span className="code">{l.code}</span>
                  <div className="meta">{l.name}</div>
                </Link>
                <span className="pill grey">DLC {fr(l.dlc)}</span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/fabrication" className="btn ghost">Noter une fabrication</Link>
      </section>
    </>
  );
}
