import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { NC_CATEGORIES, SOURCES } from "@/lib/ref";
import { LEVEL_TEXT } from "@/lib/nc";
import { addNC } from "@/app/actions/saisies";
import { Author, Flash, type Msg } from "@/components/ui";
import DdppBox from "@/components/DdppBox";

type NC = { id: number; source: string; description: string; batch_codes: string; created_at: string; closed_at: string | null; level: number; category: string };

export default async function NonConformites({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<NC>(
    "SELECT id, source, description, batch_codes, created_at, closed_at, level, category FROM nonconformities WHERE user_id = ? ORDER BY closed_at IS NOT NULL, id DESC LIMIT 100",
    [s.uid],
  );
  const lots = await all<{ id: number; code: string; name: string }>(
    "SELECT b.id, b.code, r.name FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.id DESC LIMIT 30",
    [s.uid],
  );
  const open = rows.filter((r) => !r.closed_at);
  const closed = rows.filter((r) => r.closed_at);
  const Item = ({ n }: { n: NC }) => (
    <li>
      <Link href={`/non-conformites/${n.id}`} className="rowlink">
        {n.description}
        <div className="meta">{NC_CATEGORIES[n.category] ?? SOURCES[n.source] ?? n.source} · {fr(n.created_at)}{n.batch_codes ? ` · lot ${n.batch_codes}` : ""}</div>
      </Link>
      <span style={{ display: "grid", gap: 4, justifyItems: "end" }}>
        <span className={n.closed_at ? "pill" : "pill bad"}>{n.closed_at ? "Clôturée" : "Ouverte"}</span>
        <span className="pill grey">Niveau {n.level}</span>
      </span>
    </li>
  );

  return (
    <>
      <h1>Non-conformités</h1>
      <p className="sub">Chaque écart, ce qui a été fait, et quand c&apos;est réglé. Elles s&apos;ouvrent aussi toutes seules quand une valeur est hors limites.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Ouvertes ({open.length})</h2>
        {open.length === 0 ? <p className="meta">Aucune non-conformité ouverte.</p> : <ul className="list">{open.map((n) => <Item key={n.id} n={n} />)}</ul>}
      </section>

      <DdppBox />

      <section className="card" id="nouvelle">
        <h2>Signaler un problème</h2>
        <p className="meta" style={{ marginTop: -4 }}>Notez-le même s&apos;il est déjà réglé. Les écarts gérés sont la preuve que le PMS fonctionne.</p>
        <form action={addNC}>
          <label>1. Quoi ?</label>
          <div className="seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            {Object.entries(NC_CATEGORIES).map(([k, v]) => (
              <label key={k}><input type="radio" name="category" value={k} defaultChecked={k === "fabrication"} /> {v}</label>
            ))}
          </div>
          <label htmlFor="desc">Ce qui s&apos;est passé</label>
          <textarea id="desc" name="description" placeholder="ex. DLC fausse sur les faisselles" required />
          <label htmlFor="codes">Lot(s) concerné(s)</label>
          {lots.length > 0 && (
            <select id="batch_list" name="batch_list" defaultValue="" aria-label="Choisir un lot">
              <option value="">Aucun lot (ou saisie libre ci-dessous)</option>
              {lots.map((l) => <option key={l.id} value={l.code}>{l.code} · {l.name}</option>)}
            </select>
          )}
          <input id="codes" name="batch_codes" placeholder="ex. FA-261210-01" style={{ marginTop: 8 }} />

          <label style={{ marginTop: 18 }}>2. Faut-il prévenir la DDPP ?</label>
          <p className="hint" style={{ marginTop: 0 }}>Où sont les produits ?</p>
          <div className="seg">
            <label><input type="radio" name="where" value="chez_moi" defaultChecked /> Encore chez moi</label>
            <label><input type="radio" name="where" value="vendus" /> Déjà vendus</label>
          </div>
          <p className="hint">Dangereux pour la santé ?</p>
          <div className="seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            <label><input type="radio" name="danger" value="non" defaultChecked /> Non</label>
            <label className="no"><input type="radio" name="danger" value="oui" /> Oui</label>
            <label><input type="radio" name="danger" value="doute" /> Je ne sais pas</label>
          </div>
          <p className="hint">Le niveau (1 à 3) est calculé à l&apos;enregistrement : niveau 1 = écart rattrapé, niveau 2 = à signaler, niveau 3 = alerte. {LEVEL_TEXT[1]}</p>

          <label htmlFor="nc-action" style={{ marginTop: 18 }}>3. Ce que vous avez fait, tout de suite</label>
          <input id="nc-action" name="action" placeholder="facultatif" />
          <label htmlFor="prevention">Pour que ça ne recommence pas</label>
          <input id="prevention" name="prevention" placeholder="facultatif" />
          <Author />
          <button className="btn" type="submit">Enregistrer la fiche</button>
          <p className="hint">Vous la clôturerez une fois la cause corrigée et vérifiée.</p>
        </form>
      </section>

      {closed.length > 0 && (
        <section className="card">
          <h2>Clôturées</h2>
          <ul className="list">{closed.map((n) => <Item key={n.id} n={n} />)}</ul>
        </section>
      )}
    </>
  );
}
