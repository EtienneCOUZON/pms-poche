import Link from "next/link";
import { isOwner, requireAdmin } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr } from "@/lib/dates";
import { FILIERES, STATUTS } from "@/lib/ref";
import { adminResetPassword, deleteUser, setAdmin } from "@/app/actions/admin";
import { Flash } from "@/components/ui";

type U = {
  id: number; email: string; farm_name: string; phone: string; address: string; statut: string; filieres: string;
  agrement: string; responsable: string; created_at: string; newsletter: number; is_admin: number; onboarded: number;
  batches: number; releves: number; nc_open: number; last_at: string | null;
};

/** Espace Admin : tous les comptes, leurs informations, nommer un administrateur, supprimer un compte */
export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; erreur?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const users = await all<U>(
    `SELECT u.id, u.email, u.farm_name, u.phone, u.address, u.statut, u.filieres, u.agrement, u.responsable, u.created_at,
       u.newsletter, u.is_admin, u.onboarded,
       (SELECT COUNT(*) FROM batches b WHERE b.user_id = u.id AND b.cancelled_at IS NULL) AS batches,
       (SELECT COUNT(*) FROM readings r WHERE r.user_id = u.id AND r.cancelled_at IS NULL)
         + (SELECT COUNT(*) FROM cleanings c WHERE c.user_id = u.id AND c.cancelled_at IS NULL) AS releves,
       (SELECT COUNT(*) FROM nonconformities n WHERE n.user_id = u.id AND n.closed_at IS NULL) AS nc_open,
       MAX((SELECT MAX(created_at) FROM readings WHERE user_id = u.id), (SELECT MAX(created_at) FROM cleanings WHERE user_id = u.id),
           (SELECT MAX(created_at) FROM batches WHERE user_id = u.id), u.created_at) AS last_at
     FROM users u
     WHERE (? = '' OR u.email LIKE ? OR u.farm_name LIKE ? OR u.phone LIKE ?)
     ORDER BY u.id DESC`,
    [q, `%${q}%`, `%${q}%`, `%${q}%`],
  );
  const admin = (u: U) => isOwner(u.email) || Number(u.is_admin) === 1;
  const total = q ? null : users.length;

  return (
    <>
      <h1>Espace admin</h1>
      <p className="sub">Tous les comptes de Mon PMS.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />

      <section className="card">
        <div className="stats">
          <div className="stat"><b>{total ?? users.length}</b><span>{q ? "résultats" : "comptes"}</span></div>
          <div className="stat"><b>{users.filter(admin).length}</b><span>administrateurs</span></div>
          <div className="stat"><b>{users.filter((u) => u.newsletter).length}</b><span>abonnés newsletter</span></div>
          <div className="stat"><b>{users.filter((u) => !u.onboarded).length}</b><span>mise en place non finie</span></div>
        </div>
        <a href="/admin/newsletter" className="btn ghost">Exporter les abonnés (CSV pour Infomaniak)</a>
      </section>

      <form method="get" action="/admin" className="search">
        <input name="q" type="search" defaultValue={q} placeholder="Rechercher : ferme, e-mail, téléphone" aria-label="Rechercher un compte" />
        <button className="btn small" type="submit">OK</button>
      </form>
      {q && <p className="meta" style={{ margin: "-4px 0 10px" }}><Link href="/admin">Effacer la recherche</Link></p>}

      <div className="users">
        {users.length === 0 && <section className="card"><p className="meta">Aucun compte.</p></section>}
        {users.map((u) => (
          <details key={u.id} className="ucard">
            <summary>
              <span className="tx">
                <b>{u.farm_name}</b>
                <span className="meta">{u.email}</span>
              </span>
              <span className="badges">
                {u.id === me.uid && <span className="pill grey">Vous</span>}
                {admin(u) && <span className="pill adm">Admin</span>}
                {!u.onboarded && <span className="pill todo">À démarrer</span>}
              </span>
            </summary>
            <div className="ubody">
              <dl className="kv">
                <dt>Téléphone</dt><dd>{u.phone ? <a href={`tel:${u.phone.replace(/\s/g, "")}`}>{u.phone}</a> : "—"}</dd>
                <dt>Adresse</dt><dd>{u.address || "—"}</dd>
                <dt>Statut</dt><dd>{STATUTS[u.statut]?.split(" (")[0] ?? "—"}{u.agrement ? ` · ${u.agrement}` : ""}</dd>
                <dt>Filières</dt><dd>{u.filieres ? u.filieres.split(",").map((k) => FILIERES[k] ?? k).join(", ") : "—"}</dd>
                <dt>Responsable</dt><dd>{u.responsable || "—"}</dd>
                <dt>Inscrit le</dt><dd>{fr(u.created_at)}</dd>
                <dt>Dernière saisie</dt><dd>{u.last_at ? fr(u.last_at) : "—"}</dd>
                <dt>Activité</dt><dd>{Number(u.batches)} lots · {Number(u.releves)} relevés · {Number(u.nc_open)} NC ouverte{Number(u.nc_open) > 1 ? "s" : ""}</dd>
                <dt>Newsletter</dt><dd>{u.newsletter ? "Oui" : "Non"}</dd>
              </dl>

              <div className="uactions">
                {isOwner(u.email) ? (
                  <p className="hint">Administrateur permanent.</p>
                ) : admin(u) ? (
                  u.id !== me.uid && (
                    <form action={setAdmin}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="on" value="0" />
                      <button className="btn small ghost" type="submit">Retirer les droits admin</button>
                    </form>
                  )
                ) : (
                  <form action={setAdmin}>
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="on" value="1" />
                    <button className="btn small" type="submit">Passer admin</button>
                  </form>
                )}

                <details className="sub-details">
                  <summary>Réinitialiser le mot de passe</summary>
                  <form action={adminResetPassword} style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <input type="hidden" name="id" value={u.id} />
                    <input name="password" placeholder="Mot de passe provisoire (8 car. min.)" minLength={8} required aria-label="Mot de passe provisoire" />
                    <button className="btn small" type="submit">Valider</button>
                  </form>
                </details>

                {u.id !== me.uid && !isOwner(u.email) && (
                  <details className="sub-details danger">
                    <summary>Supprimer ce compte</summary>
                    <form action={deleteUser} className="delbox">
                      <input type="hidden" name="id" value={u.id} />
                      <p>
                        Le compte et <b>toutes ses données</b> (lots, relevés, non-conformités, fiches…) seront effacés
                        définitivement. Impossible de revenir en arrière.
                      </p>
                      <label htmlFor={`del-${u.id}`}>Pour confirmer, retapez l&apos;e-mail : {u.email}</label>
                      <input id={`del-${u.id}`} name="confirm" type="email" autoComplete="off" required placeholder={u.email} />
                      <button className="btn danger" type="submit">Supprimer définitivement</button>
                    </form>
                  </details>
                )}
              </div>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}
