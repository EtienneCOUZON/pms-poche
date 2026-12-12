import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { NC_CATEGORIES, SOURCES } from "@/lib/ref";
import { Flash, type Msg } from "@/components/ui";

type NC = { id: number; source: string; description: string; batch_codes: string; created_at: string; closed_at: string | null; level: number; category: string };

export default async function NonConformites({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<NC>(
    "SELECT id, source, description, batch_codes, created_at, closed_at, level, category FROM nonconformities WHERE user_id = ? ORDER BY closed_at IS NOT NULL, id DESC LIMIT 100",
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

      <Link href="/non-conformites/nouvelle" className="bigbtn">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 4 2.5 20h19L12 4Zm0 6v4.5m0 3v.01" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <span className="tx"><b>Signaler une non-conformité</b><small>Incident, réclamation, écart</small></span>
      </Link>

      <section className="card">
        <h2>Ouvertes ({open.length})</h2>
        {open.length === 0 ? <p className="meta">Aucune non-conformité ouverte.</p> : <ul className="list">{open.map((n) => <Item key={n.id} n={n} />)}</ul>}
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
