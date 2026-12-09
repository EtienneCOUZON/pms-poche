import { requireAdmin } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { adminResetPassword } from "@/app/actions/admin";
import { Flash, type Msg } from "@/components/ui";

type U = { id: number; email: string; farm_name: string; phone: string; created_at: string; newsletter: number; batches: number };

export default async function Admin({ searchParams }: { searchParams: Msg }) {
  await requireAdmin();
  const m = await searchParams;
  const users = await all<U>(
    `SELECT u.id, u.email, u.farm_name, u.phone, u.created_at, u.newsletter, (SELECT COUNT(*) FROM batches b WHERE b.user_id = u.id) AS batches
     FROM users u ORDER BY u.id DESC`,
  );
  const subs = users.filter((u) => u.newsletter).length;

  return (
    <>
      <h1>Administration</h1>
      <Flash {...m} />
      <section className="card">
        <div className="stats">
          <div className="stat"><b>{users.length}</b><span>comptes</span></div>
          <div className="stat"><b>{subs}</b><span>abonnés newsletter</span></div>
        </div>
        <a href="/admin/newsletter" className="btn">Exporter les abonnés (CSV pour Infomaniak)</a>
      </section>
      <section className="card">
        <h2>Comptes</h2>
        <ul className="list">
          {users.map((u) => (
            <li key={u.id} className="block">
              <b>{u.farm_name}</b> <span className="meta">· {u.email}{u.phone ? <> · <a href={`tel:${u.phone.replace(/\s/g, "")}`}>{u.phone}</a></> : null}</span>
              <div className="meta">Inscrit le {fr(u.created_at)} · {Number(u.batches)} lots · newsletter {u.newsletter ? "oui" : "non"}</div>
              <details style={{ marginTop: 6 }}>
                <summary style={{ fontSize: 13.5 }}>Réinitialiser le mot de passe</summary>
                <form action={adminResetPassword} style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <input type="hidden" name="id" value={u.id} />
                  <input name="password" placeholder="Mot de passe provisoire (8 car. min.)" minLength={8} required aria-label="Mot de passe provisoire" />
                  <button className="btn small" type="submit">Valider</button>
                </form>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
