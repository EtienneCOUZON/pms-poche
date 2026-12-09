import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { SOURCES } from "@/lib/ref";
import { addNC } from "@/app/actions/saisies";
import { Author, Flash, type Msg } from "@/components/ui";
import DdppBox from "@/components/DdppBox";

type NC = { id: number; source: string; description: string; batch_codes: string; created_at: string; closed_at: string | null };

export default async function NonConformites({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<NC>(
    "SELECT id, source, description, batch_codes, created_at, closed_at FROM nonconformities WHERE user_id = ? ORDER BY closed_at IS NOT NULL, id DESC LIMIT 100",
    [s.uid],
  );
  const open = rows.filter((r) => !r.closed_at);
  const closed = rows.filter((r) => r.closed_at);
  const Item = ({ n }: { n: NC }) => (
    <li>
      <Link href={`/non-conformites/${n.id}`} className="rowlink">
        {n.description}
        <div className="meta">{fr(n.created_at)} · {SOURCES[n.source] ?? n.source}{n.batch_codes ? ` · lot ${n.batch_codes}` : ""}</div>
      </Link>
      <span className={n.closed_at ? "pill" : "pill bad"}>{n.closed_at ? "Clôturée" : "Ouverte"}</span>
    </li>
  );

  return (
    <>
      <h1>Non-conformités</h1>
      <p className="sub">Elles s&apos;ouvrent toutes seules quand une valeur est hors limites. Pour clôturer : action corrective et devenir du produit.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Ouvertes ({open.length})</h2>
        {open.length === 0 ? <p className="meta">Aucune non-conformité ouverte.</p> : <ul className="list">{open.map((n) => <Item key={n.id} n={n} />)}</ul>}
      </section>

      <DdppBox />

      <section className="card" id="nouvelle">
        <h2>Nouvelle non-conformité</h2>
        <form action={addNC}>
          <label htmlFor="source">Origine</label>
          <select id="source" name="source" defaultValue="manuel">
            <option value="manuel">Incident constaté</option>
            <option value="reclamation">Réclamation client</option>
          </select>
          <label htmlFor="desc">Ce qui s&apos;est passé</label>
          <textarea id="desc" name="description" placeholder="ex. coupure de courant de 3 h cette nuit, chambre froide à 9 °C" required />
          <label htmlFor="codes">Lot(s) concerné(s)</label>
          <input id="codes" name="batch_codes" placeholder="ex. FR-261209-01" />
          <label htmlFor="nc-action">Correction immédiate</label>
          <input id="nc-action" name="action" placeholder="facultatif" />
          <Author />
          <button className="btn" type="submit">Ouvrir la non-conformité</button>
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
