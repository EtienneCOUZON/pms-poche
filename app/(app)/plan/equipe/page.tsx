import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { addTeamMember, archiveTeamMember } from "@/app/actions/plan";
import { Back, Flash, type Msg } from "@/components/ui";

/** Équipe : les personnes qui saisissent. Leur nom est proposé dans « Fait par » à chaque saisie. */
export default async function Equipe({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<{ id: number; name: string; role: string }>("SELECT id, name, role FROM team_members WHERE user_id = ? AND archived = 0 ORDER BY name", [s.uid]);
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Équipe</h1>
      <p className="sub">Les personnes qui saisissent. Leur prénom est proposé dans « Fait par ».</p>
      <Flash {...m} />
      <section className="card">
        {rows.length === 0 ? <p className="meta">Personne pour l&apos;instant : « Fait par » reste une saisie libre.</p> : (
          <ul className="list">
            {rows.map((r) => (
              <li key={r.id}>
                <span><b>{r.name}</b>{r.role && <div className="meta">{r.role}</div>}</span>
                <form action={archiveTeamMember}>
                  <input type="hidden" name="id" value={r.id} />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card">
        <h2>Ajouter une personne</h2>
        <form action={addTeamMember}>
          <label htmlFor="name">Prénom</label>
          <input id="name" name="name" required />
          <label htmlFor="role">Rôle (facultatif)</label>
          <input id="role" name="role" placeholder="ex. responsable PMS, fromager" />
          <button className="btn" type="submit">Ajouter</button>
        </form>
      </section>
    </>
  );
}
