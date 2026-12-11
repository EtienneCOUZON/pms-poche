import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, num, today } from "@/lib/dates";
import { FREQUENCES } from "@/lib/ref";
import { cleaningPlanToday, equipmentToday } from "@/lib/today";
import { QUICK_ACTIONS } from "@/lib/ref";
import { addCleaning, addCleaningPlan, addEquipment, addReading, archiveCleaningPlan, archiveEquipment } from "@/app/actions/saisies";
import { Author, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";

type Reading = { id: number; name: string; value: number; conform: number; action: string; author: string; created_at: string; cancelled_at: string | null; cancel_reason: string | null };
type Cleaning = { id: number; zone: string; notes: string; author: string; created_at: string; cancelled_at: string | null; cancel_reason: string | null };

export default async function Releves({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const d = today();
  const [eqs, plan, readings, cleanings] = await Promise.all([
    equipmentToday(s.uid),
    cleaningPlanToday(s.uid),
    all<Reading>(
      `SELECT r.id, e.name, r.value, r.conform, r.action, r.author, r.created_at, r.cancelled_at, r.cancel_reason
       FROM readings r JOIN equipment e ON e.id = r.equipment_id WHERE r.user_id = ? AND r.created_at LIKE ? ORDER BY r.id DESC`,
      [s.uid, `${d}%`],
    ),
    all<Cleaning>("SELECT id, zone, notes, author, created_at, cancelled_at, cancel_reason FROM cleanings WHERE user_id = ? AND created_at LIKE ? ORDER BY id DESC", [s.uid, `${d}%`]),
  ]);

  return (
    <>
      <h1>Relevés</h1>
      <p className="sub">Températures et nettoyage. L&apos;heure est enregistrée automatiquement.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Température</h2>
        {eqs.length === 0 ? (
          <p className="meta">Ajoutez d&apos;abord une enceinte en bas de page.</p>
        ) : (
          <form action={addReading}>
            <label htmlFor="eq">Enceinte</label>
            <select id="eq" name="equipment_id" required>
              {eqs.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({num(e.min_temp)} à {num(e.max_temp)} °C){e.value !== null ? " ✓" : ""}
                </option>
              ))}
            </select>
            <div className="row">
              <div>
                <label htmlFor="value">Température (°C)</label>
                <input id="value" name="value" inputMode="decimal" placeholder="ex. 3,4" required />
              </div>
              <div>
                <Author />
              </div>
            </div>
            <label>Si hors limites : ce que vous avez fait</label>
            <div className="chips">
              {QUICK_ACTIONS.map((q) => (
                <label key={q}><input type="checkbox" name="acts" value={q} /> {q}</label>
              ))}
            </div>
            <label htmlFor="action">Précision (facultatif)</label>
            <input id="action" name="action" placeholder="ex. porte mal fermée, refermée, produits contrôlés à 10 h" />
            <button className="btn" type="submit">Enregistrer le relevé</button>
          </form>
        )}
      </section>

      <section className="card" id="nettoyage">
        <h2>Nettoyage</h2>
        <form action={addCleaning}>
          <label htmlFor="plan">Zone ou matériel</label>
          <select id="plan" name="plan_id" defaultValue={plan.find((p) => p.due)?.id ?? ""}>
            <option value="">Autre (préciser ci-dessous)</option>
            {plan.map((p) => (
              <option key={p.id} value={p.id}>{p.zone}{p.due ? " – à faire" : ""}</option>
            ))}
          </select>
          <label htmlFor="zone">Autre zone (nettoyage ponctuel : murs, plafonds, reprise après fermeture…)</label>
          <input id="zone" name="zone" placeholder="facultatif" />
          <div className="row">
            <div>
              <label htmlFor="c-notes">Remarque</label>
              <input id="c-notes" name="notes" placeholder="facultatif" />
            </div>
            <div>
              <Author id="c-author" />
            </div>
          </div>
          <button className="btn ghost" type="submit">Enregistrer le nettoyage</button>
        </form>
      </section>

      <section className="card">
        <h2>Aujourd&apos;hui ({fr(d)})</h2>
        {readings.length === 0 && cleanings.length === 0 ? (
          <p className="meta">Rien d&apos;enregistré pour l&apos;instant.</p>
        ) : (
          <ul className="list">
            {readings.map((r) => (
              <li key={`r${r.id}`} className="block">
                <div className={r.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{r.name}</b>
                    <div className="meta">{r.created_at.slice(11)}{r.author ? ` · ${r.author}` : ""}{r.action ? ` · Action : ${r.action}` : ""}</div>
                  </span>
                  <span className={r.conform ? "pill" : "pill bad"}>{num(r.value)} °C</span>
                </div>
                <CancelledNote at={r.cancelled_at} reason={r.cancel_reason} />
                {!r.cancelled_at && <CancelForm table="readings" id={r.id} back="/releves" />}
              </li>
            ))}
            {cleanings.map((c) => (
              <li key={`c${c.id}`} className="block">
                <div className={c.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>Nettoyage : {c.zone}</b>
                    <div className="meta">{c.created_at.slice(11)}{c.author ? ` · ${c.author}` : ""}{c.notes ? ` · ${c.notes}` : ""}</div>
                  </span>
                  <span className="pill">Fait</span>
                </div>
                <CancelledNote at={c.cancelled_at} reason={c.cancel_reason} />
                {!c.cancelled_at && <CancelForm table="cleanings" id={c.id} back="/releves" />}
              </li>
            ))}
          </ul>
        )}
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

      <details className="card">
        <summary>Mon plan de nettoyage ({plan.length})</summary>
        <ul className="list" style={{ marginTop: 10 }}>
          {plan.map((p) => (
            <li key={p.id}>
              <span>
                {p.zone}
                <div className="meta">{FREQUENCES[p.frequency] ?? p.frequency}{p.product ? ` · ${p.product}` : ""}{p.last ? ` · dernier : ${fr(p.last)}` : ""}</div>
              </span>
              <form action={archiveCleaningPlan}>
                <input type="hidden" name="id" value={p.id} />
                <button className="linkbtn" type="submit">Retirer</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addCleaningPlan}>
          <label htmlFor="p-zone">Zone ou matériel</label>
          <input id="p-zone" name="zone" placeholder="ex. Cuve de caillage, trancheuse, chambre froide" required />
          <div className="row">
            <div>
              <label htmlFor="p-freq">Fréquence</label>
              <select id="p-freq" name="frequency" defaultValue="jour">
                {Object.entries(FREQUENCES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="p-prod">Produit, dosage</label>
              <input id="p-prod" name="product" placeholder="ex. détergent-désinfectant 2 %" />
            </div>
          </div>
          <button className="btn ghost" type="submit">Ajouter au plan</button>
        </form>
      </details>
    </>
  );
}
