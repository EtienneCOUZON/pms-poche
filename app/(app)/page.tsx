import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { fr, num, today } from "@/lib/dates";
import { planToday } from "@/lib/tasks";
import { getProfile, visible } from "@/lib/profile";
import { addCleaning, addDailyCheck, addReading } from "@/app/actions/saisies";
import { setMode } from "@/app/actions/plan";
import { Author, Flash, type Msg } from "@/components/ui";

const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const longDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const day = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} ${d} ${MONTHS[m - 1]}`;
};

/** « Mes relevés » : ce que le plan de l'atelier demande aujourd'hui. Le mode (simplifié ou complet) décide de ce qui est affiché. */
export default async function Aujourdhui({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();
  const profile = await getProfile(s.uid);
  const showClean = visible(profile.mode, "nettoyage");
  const showMes = visible(profile.mode, "mesures");

  const [plan, user, check, ncs, lots, recipes, doneToday] = await Promise.all([
    planToday(s.uid),
    one<{ address: string }>("SELECT address FROM users WHERE id = ?", [s.uid]),
    one<{ ok: number; notes: string; created_at: string }>(
      "SELECT ok, notes, created_at FROM daily_checks WHERE user_id = ? AND day = ? AND cancelled_at IS NULL ORDER BY id DESC LIMIT 1",
      [s.uid, d],
    ),
    all<{ id: number; description: string; created_at: string; level: number }>(
      "SELECT id, description, created_at, level FROM nonconformities WHERE user_id = ? AND closed_at IS NULL ORDER BY id DESC",
      [s.uid],
    ),
    all<{ id: number; code: string; name: string; dlc: string }>(
      `SELECT b.id, b.code, r.name, b.dlc FROM batches b JOIN recipes r ON r.id = b.recipe_id
       WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.id DESC LIMIT 3`,
      [s.uid],
    ),
    all<{ id: number; name: string; checks: number }>(
      `SELECT r.id, r.name, (SELECT COUNT(*) FROM recipe_checks c WHERE c.recipe_id = r.id) AS checks
       FROM recipes r WHERE r.user_id = ? AND r.archived = 0 ORDER BY r.id LIMIT 1`,
      [s.uid],
    ),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM readings WHERE user_id = ? AND cancelled_at IS NULL AND created_at LIKE ?", [s.uid, `${d}%`]),
  ]);

  const tempsTodo = plan.equipments.filter((e) => e.value === null);
  const tempsDone = plan.equipments.filter((e) => e.value !== null);
  const cleanDue = showClean ? plan.cleaning.filter((p) => p.due) : [];
  const insDue = showMes ? plan.instruments.filter((i) => i.due) : [];
  const anaDue = plan.analyses.filter((a) => a.left > 0);
  const left = tempsTodo.length + cleanDue.length + insDue.length + anaDue.length + (check ? 0 : 1);
  const recipe = recipes[0];

  return (
    <>
      <section className="panel">
        <span className="pill">{longDate(d)}</span>
        <h1>Mes relevés</h1>
        <p>{left === 0 ? "Tout est fait pour aujourd'hui. Bravo." : `Encore ${left} chose${left > 1 ? "s" : ""} à faire aujourd'hui.`}</p>
      </section>
      <Flash {...m} />

      {!user?.address && (
        <Link href="/atelier" className="card warn" style={{ display: "block", textDecoration: "none" }}>
          <b>Complétez votre fiche atelier</b>
          <div>Adresse, statut sanitaire et responsable du PMS : ils servent aux étiquettes et au registre.</div>
        </Link>
      )}

      {ncs.length > 0 && (
        <Link href="/non-conformites" className="card" style={{ display: "block", textDecoration: "none", borderColor: "var(--red)" }}>
          <span className="pill bad">{ncs.length} non-conformité{ncs.length > 1 ? "s" : ""} à clôturer</span>
          <div style={{ marginTop: 6 }}><b>{ncs[0].description}</b></div>
          <div className="meta">Renseignez la cause et le devenir des produits, puis clôturez.</div>
        </Link>
      )}

      <section className="card">
        <h2>À faire aujourd&apos;hui</h2>
        <p className="meta" style={{ marginTop: -4 }}>Calculé à partir de votre plan</p>

        {recipe && (
          <Link href="/fabrication" className="task">
            <span className="tx"><b>Fabrication du jour</b><span className="meta">{recipe.name}{Number(recipe.checks) > 0 ? ` · ${recipe.checks} point${Number(recipe.checks) > 1 ? "s" : ""} critique${Number(recipe.checks) > 1 ? "s" : ""}` : ""}</span></span>
            <span className="btn small">Commencer</span>
          </Link>
        )}

        {tempsTodo.map((e) => (
          <div key={e.id} className="task" style={{ display: "block" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <span><b>{e.name}</b><span className="meta">Température · {num(e.min_temp)} à {num(e.max_temp)} °C</span></span>
              <span className="pill todo">À faire</span>
            </div>
            <form action={addReading} style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input type="hidden" name="equipment_id" value={e.id} />
              <input type="hidden" name="back" value="/" />
              <input name="value" inputMode="decimal" placeholder="°C" aria-label={`Température ${e.name}`} required style={{ maxWidth: 100 }} />
              <input name="author" placeholder="Prénom" aria-label="Fait par" />
              <button className="btn small" type="submit">OK</button>
            </form>
          </div>
        ))}

        {cleanDue.map((p) => (
          <div key={p.id} className="task">
            <span className="tx"><b>{p.zone}</b><span className="meta">Nettoyage · {p.frequency === "fabrication" ? "après chaque fabrication" : p.frequency === "jour" ? "chaque jour" : p.frequency === "semaine" ? "chaque semaine" : "chaque mois"}</span></span>
            <form action={addCleaning}>
              <input type="hidden" name="plan_id" value={p.id} />
              <input type="hidden" name="back" value="/" />
              <button className="btn small" type="submit">Fait</button>
            </form>
          </div>
        ))}

        {insDue.map((i) => (
          <Link key={i.id} href="/mesures" className="task">
            <span className="tx"><b>{i.name}</b><span className="meta">Mesure de contrôle · {i.frequency === "utilisation" ? "avant chaque série de mesures" : "chaque mois"}</span></span>
            <span className="pill todo">À faire</span>
          </Link>
        ))}

        {anaDue.map((a) => (
          <Link key={a.id} href="/analyses" className="task">
            <span className="tx"><b>{a.label}</b><span className="meta">{a.left} prélèvement{a.left > 1 ? "s" : ""} à faire ce mois</span></span>
            <span className="pill todo">Ce mois</span>
          </Link>
        ))}

        {check ? (
          <div className="task">
            <span className="tx"><b>Contrôles visuels du jour</b><span className="meta">à {check.created_at.slice(11)}{check.notes ? ` · ${check.notes}` : ""}</span></span>
            <span className={check.ok ? "pill" : "pill bad"}>{check.ok ? "RAS" : "Anomalie signalée"}</span>
          </div>
        ) : (
          <div className="task" style={{ display: "block" }}>
            <b>Contrôles visuels du jour</b>
            <span className="meta">Tenues propres, lavage des mains, locaux, étiquettes vérifiées.</span>
            <form action={addDailyCheck}>
              <input type="hidden" name="ok" value="1" />
              <input type="hidden" name="back" value="/" />
              <button className="btn" type="submit" style={{ marginTop: 8 }}>Tout est en ordre (RAS)</button>
            </form>
            <details style={{ marginTop: 12 }}>
              <summary>Signaler une anomalie</summary>
              <form action={addDailyCheck}>
                <input type="hidden" name="ok" value="0" />
                <input type="hidden" name="back" value="/" />
                <label htmlFor="dc-notes">Ce qui ne va pas</label>
                <input id="dc-notes" name="notes" placeholder="ex. tenue de travail sale, étiquettes sans DLC" required />
                <Author id="dc-author" />
                <button className="btn ghost" type="submit">Enregistrer l&apos;anomalie</button>
              </form>
            </details>
          </div>
        )}

        {tempsDone.length > 0 && (
          <Link href="/historique" className="hint" style={{ display: "inline-block", marginTop: 8 }}>
            {Number(doneToday?.n ?? 0)} relevé{Number(doneToday?.n ?? 0) > 1 ? "s" : ""} déjà fait{Number(doneToday?.n ?? 0) > 1 ? "s" : ""} aujourd&apos;hui ({tempsDone.map((e) => e.name.toLowerCase()).join(", ")}) →
          </Link>
        )}
      </section>

      <section className="card">
        <h2>Noter un relevé</h2>
        <div className="tiles">
          <Link href="/fabrication" className="tile"><b>Fabrication du jour</b><span>Crée le lot et relève les points critiques</span></Link>
          <Link href="/releves" className="tile">
            <b>Température</b><span>Frigos, chambres froides</span>
            {tempsTodo.length > 0 && <span className="n">{tempsTodo.length} à faire</span>}
          </Link>
          {showClean && (
            <Link href="/releves#nettoyage" className="tile">
              <b>Nettoyage</b><span>Selon votre plan</span>
              {cleanDue.length > 0 && <span className="n">{cleanDue.length} attendu{cleanDue.length > 1 ? "s" : ""}</span>}
            </Link>
          )}
          <Link href="/analyses" className="tile">
            <b>Analyse</b><span>Prélèvement, résultat</span>
            {anaDue.length > 0 && <span className="n">{anaDue.reduce((a, x) => a + x.left, 0)} à faire</span>}
          </Link>
          {showMes && (
            <Link href="/mesures" className="tile">
              <b>Mesure de contrôle</b><span>Thermomètres, pH-mètre</span>
              {insDue.length > 0 && <span className="n">{insDue.length} à faire</span>}
            </Link>
          )}
        </div>
        <Link href="/historique" className="hint" style={{ display: "inline-block", marginTop: 10 }}>Registre des relevés →</Link>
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
      </section>

      <section className="card soft">
        <h2>{profile.mode === "simplifie" ? "Mode simplifié" : "Mode complet"}</h2>
        <p className="meta" style={{ marginTop: -4 }}>
          {profile.mode === "simplifie" ? "Nettoyage, mesures de contrôle et bilan de lot sont masqués." : "Tout est affiché : nettoyage, mesures de contrôle, bilan de lot."}
        </p>
        <form action={setMode}>
          <input type="hidden" name="mode" value={profile.mode === "simplifie" ? "complet" : "simplifie"} />
          <input type="hidden" name="back" value="/" />
          <button className="linkbtn" type="submit">{profile.mode === "simplifie" ? "Passer en mode complet →" : "Passer en mode simplifié →"}</button>
        </form>
      </section>
    </>
  );
}
