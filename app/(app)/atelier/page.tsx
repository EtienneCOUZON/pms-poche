import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fr } from "@/lib/dates";
import { FILIERES, STATUTS, ovalMark } from "@/lib/ref";
import { changePassword, saveAtelier, saveNewsletter } from "@/app/actions/compte";
import { Flash, type Msg } from "@/components/ui";

type U = {
  email: string; farm_name: string; phone: string; address: string; filieres: string; statut: string; agrement: string; responsable: string;
  newsletter: number; newsletter_at: string | null;
};

export default async function Atelier({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const u = (await one<U>("SELECT * FROM users WHERE id = ?", [s.uid]))!;
  const fil = u.filieres.split(",");

  return (
    <>
      <h1>Fiche atelier</h1>
      <p className="sub">Remplie une fois. Elle apparaît sur vos étiquettes, vos bons de livraison et en tête du registre.</p>
      <Flash {...m} />

      <section className="card">
        <form action={saveAtelier}>
          <label htmlFor="farm">Nom de la ferme ou de l&apos;atelier</label>
          <input id="farm" name="farm" defaultValue={u.farm_name} required />
          <label htmlFor="phone">Téléphone</label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" defaultValue={u.phone} placeholder="ex. 06 12 34 56 78" />
          <label htmlFor="address">Adresse (affichée sur les étiquettes)</label>
          <textarea id="address" name="address" defaultValue={u.address} placeholder={"ex. Lieu-dit Les Tilleuls\n46100 Figeac"} />
          <label>Filières</label>
          <div className="chips">
            {Object.entries(FILIERES).map(([k, v]) => (
              <label key={k}>
                <input type="checkbox" name="filieres" value={k} defaultChecked={fil.includes(k)} />
                {v}
              </label>
            ))}
          </div>
          <label htmlFor="statut">Statut sanitaire</label>
          <select id="statut" name="statut" defaultValue={u.statut}>
            {Object.entries(STATUTS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <p className="hint">
            Dérogation : livraison d&apos;autres commerces dans un rayon de 80 km et dans la limite de quantités hebdomadaires.
            Au-delà, l&apos;agrément est nécessaire.
          </p>
          <label htmlFor="agrement">Numéro d&apos;agrément (si agréé)</label>
          <input id="agrement" name="agrement" defaultValue={u.agrement} placeholder="ex. 46.042.001" />
          {u.agrement && <p className="hint">Marque d&apos;identification sur les étiquettes : <b>{ovalMark(u.agrement)}</b></p>}
          <label htmlFor="responsable">Responsable du PMS (formé à l&apos;hygiène / HACCP)</label>
          <input id="responsable" name="responsable" defaultValue={u.responsable} placeholder="Prénom Nom" />
          <button className="btn" type="submit">Enregistrer</button>
        </form>
      </section>

      <section className="card">
        <h2>Conseils par e-mail</h2>
        <form action={saveNewsletter}>
          <label className="check" style={{ marginTop: 0 }}>
            <input type="checkbox" name="newsletter" defaultChecked={!!u.newsletter} />
            <span>Recevoir nos conseils : normes, contrôles DDPP, astuces PMS (un e-mail de temps en temps)</span>
          </label>
          {u.newsletter_at && <p className="hint">Choix enregistré le {fr(u.newsletter_at)}.</p>}
          <button className="btn ghost" type="submit">Enregistrer mon choix</button>
        </form>
      </section>

      <section className="card">
        <h2>Mon compte</h2>
        <p className="meta" style={{ marginTop: -4 }}>{u.email}</p>
        <form action={changePassword}>
          <div className="row">
            <div>
              <label htmlFor="cur">Mot de passe actuel</label>
              <input id="cur" name="current" type="password" autoComplete="current-password" required />
            </div>
            <div>
              <label htmlFor="nxt">Nouveau</label>
              <input id="nxt" name="next" type="password" autoComplete="new-password" minLength={8} required />
            </div>
          </div>
          <button className="btn ghost" type="submit">Changer le mot de passe</button>
        </form>
      </section>
    </>
  );
}
