import { requireUser } from "@/lib/auth";
import { NC_CATEGORIES } from "@/lib/ref";
import { addNC } from "@/app/actions/saisies";
import { Author, Back, Flash, type Msg } from "@/components/ui";
import DdppBox from "@/components/DdppBox";
import BatchPicker from "@/components/BatchPicker";

/** Signaler une non-conformité : quoi, faut-il prévenir la DDPP, ce qui a été fait */
export default async function NouvelleNC({ searchParams }: { searchParams: Msg }) {
  await requireUser();
  const m = await searchParams;
  return (
    <>
      <Back href="/non-conformites" label="Non-conformités" />
      <h1>Signaler une non-conformité</h1>
      <p className="sub">Même si c&apos;est déjà réglé : un écart géré prouve que le PMS fonctionne.</p>
      <Flash {...m} />

      <section className="card">
        <form action={addNC} className="ncform">
          <label>1. Quoi ?</label>
          <div className="seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            {Object.entries(NC_CATEGORIES).map(([k, v]) => (
              <label key={k}><input type="radio" name="category" value={k} defaultChecked={k === "fabrication"} /> {v}</label>
            ))}
          </div>
          <div className="other">
            <label htmlFor="other">Précisez</label>
            <input id="other" name="category_other" placeholder="ex. Coupure d'électricité" />
          </div>
          <label htmlFor="desc">Ce qui s&apos;est passé</label>
          <textarea id="desc" name="description" placeholder="ex. DLC fausse sur les faisselles" required />
          <label>Lot(s) concerné(s)</label>
          <BatchPicker />

          <label style={{ marginTop: 18 }}>2. Où sont les produits ?</label>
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
          <DdppBox />

          <label htmlFor="nc-action" style={{ marginTop: 18 }}>3. Ce que vous avez fait, tout de suite</label>
          <input id="nc-action" name="action" placeholder="facultatif" />
          <label htmlFor="prevention">Pour que ça ne recommence pas</label>
          <input id="prevention" name="prevention" placeholder="facultatif" />
          <Author />
          <button className="btn" type="submit">Enregistrer</button>
        </form>
      </section>
    </>
  );
}
