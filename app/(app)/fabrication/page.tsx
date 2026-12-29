import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { addDays, fr, num, today } from "@/lib/dates";
import { createBatch } from "@/app/actions/saisies";
import { Author, Flash } from "@/components/ui";

type Recipe = { id: number; name: string; code: string; dlc_days: number; dlc_type: string };
type Check = { id: number; name: string; unit: string; min_val: number | null; max_val: number | null };
type Rec = { id: number; product: string; lot: string; supplier: string; created_at: string };

export default async function Fabrication({ searchParams }: { searchParams: Promise<{ recette?: string; ok?: string; erreur?: string }> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const recipes = await all<Recipe>("SELECT id, name, code, dlc_days, dlc_type FROM recipes WHERE user_id = ? AND archived = 0 ORDER BY name", [s.uid]);
  const recipe = sp.recette ? await one<Recipe>("SELECT id, name, code, dlc_days, dlc_type FROM recipes WHERE id = ? AND user_id = ? AND archived = 0", [Number(sp.recette), s.uid]) : null;

  if (recipes.length === 0) {
    return (
      <>
        <h1>Fabrication</h1>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <section className="card">
          <h2>Commencez par une recette</h2>
          <p className="meta">Nom du produit, ingrédients, allergènes, durée de vie et points à surveiller : la recette sert ensuite à chaque fabrication et à l&apos;étiquette.</p>
          <Link href="/recettes/nouvelle" className="btn">Créer ma première fiche produit</Link>
        </section>
      </>
    );
  }

  if (!recipe) {
    return (
      <>
        <h1>Fabrication</h1>
        <p className="sub">Quel produit fabriquez-vous ?</p>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <div className="tiles">
          {recipes.map((r) => (
            <Link key={r.id} href={`/fabrication?recette=${r.id}`} className="tile">
              <span className="n">{r.code}</span>
              <b>{r.name}</b>
              <span>{r.dlc_type} {r.dlc_days} jours</span>
            </Link>
          ))}
        </div>
        <Link href="/recettes" className="btn ghost" style={{ marginTop: 16 }}>Gérer mes fiches produits</Link>
      </>
    );
  }

  const checks = await all<Check>("SELECT id, name, unit, min_val, max_val FROM recipe_checks WHERE recipe_id = ? AND user_id = ? ORDER BY id", [recipe.id, s.uid]);
  const recs = await all<Rec>(
    `SELECT r.id, r.product, r.lot, su.name AS supplier, r.created_at FROM receptions r JOIN suppliers su ON su.id = r.supplier_id
     WHERE r.user_id = ? AND r.cancelled_at IS NULL AND r.decision != 'refuse' AND r.created_at >= ?
     ORDER BY r.id DESC LIMIT 40`,
    [s.uid, addDays(today(), -60)],
  );
  // Rendement habituel de ce produit (lait par pièce), d'après les lots précédents chiffrés
  const yieldRow = await one<{ l: number | null }>(
    "SELECT AVG(milk_l * 1.0 / qty_made) AS l FROM batches WHERE user_id = ? AND recipe_id = ? AND cancelled_at IS NULL AND qty_made > 0 AND milk_l > 0",
    [s.uid, recipe.id],
  );
  const usual = yieldRow?.l ? num(Math.round(Number(yieldRow.l) * 100) / 100) : "";
  const lim = (c: Check) =>
    [c.min_val !== null ? `mini ${num(c.min_val)}` : "", c.max_val !== null ? `maxi ${num(c.max_val)}` : ""].filter(Boolean).join(" · ");

  return (
    <>
      <Link href="/fabrication" className="back-link">← Changer de produit</Link>
      <h1>{recipe.name}</h1>
      <p className="sub">Le numéro de lot et la {recipe.dlc_type} ({recipe.dlc_days} jours) sont calculés à l&apos;enregistrement.</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />

      <form action={createBatch}>
        <input type="hidden" name="recipe_id" value={recipe.id} />
        <section className="card">
          <div className="row">
            <div>
              <label htmlFor="made_on">Date de fabrication</label>
              <input id="made_on" name="made_on" type="date" defaultValue={today()} required />
            </div>
            <div>
              <label htmlFor="quantity">Quantité produite</label>
              <input id="quantity" name="quantity" placeholder="ex. 24 pots" />
            </div>
          </div>
        </section>

        <section className="card">
          <h2>Quantités et rendement</h2>
          <p className="meta" style={{ marginTop: -4 }}>Facultatif : sert au stock du lot, au bilan et au rendement habituel.</p>
          <div className="row">
            <div>
              <label htmlFor="milk_l">Lait mis en œuvre (L)</label>
              <input id="milk_l" name="milk_l" inputMode="decimal" />
            </div>
            <div>
              <label htmlFor="qty_made">Pièces fabriquées</label>
              <input id="qty_made" name="qty_made" inputMode="numeric" placeholder="ex. 800" />
            </div>
          </div>
          {usual && <p className="hint">Rendement habituel : {usual} L par pièce.</p>}
        </section>

        {checks.length > 0 && (
          <section className="card">
            <h2>Points critiques</h2>
            <p className="meta" style={{ marginTop: -4 }}>Saisissez ceux déjà mesurés ; les autres (ex. une mesure à 24 h) se saisiront plus tard depuis la page du lot.</p>
            {checks.map((c) => (
              <div key={c.id}>
                <label htmlFor={`check_${c.id}`}>
                  {c.name} {c.unit && `(${c.unit})`} {lim(c) && <span style={{ fontWeight: 500 }}>· {lim(c)}</span>}
                </label>
                <input id={`check_${c.id}`} name={`check_${c.id}`} inputMode="decimal" />
              </div>
            ))}
            <label htmlFor="action">Si une valeur est hors limites : action corrective et devenir du lot</label>
            <input id="action" name="action" placeholder="ex. pasteurisation recommencée, lot déclassé" />
          </section>
        )}

        <section className="card">
          <h2>Matières premières utilisées</h2>
          {recs.length > 0 ? (
            <div style={{ display: "grid", gap: 2 }}>
              {recs.map((r) => (
                <label key={r.id} className="check" style={{ marginTop: 6 }}>
                  <input type="checkbox" name="inputs" value={r.id} />
                  <span>
                    {r.product}
                    <span className="meta"> · {r.supplier}{r.lot ? ` · lot ${r.lot}` : ""} · reçu le {fr(r.created_at.slice(0, 10))}</span>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="meta">Aucune réception récente. Notez-les ci-dessous, ou enregistrez vos réceptions pour les cocher ici.</p>
          )}
          <label htmlFor="raw_lots">Autres matières premières (ex. lait de votre troupeau)</label>
          <textarea id="raw_lots" name="raw_lots" placeholder={"ex. Lait du 08/12, traite du matin"} />
        </section>

        <section className="card">
          <label htmlFor="notes">Remarques (facultatif)</label>
          <input id="notes" name="notes" />
          <Author />
          <button className="btn" type="submit">Enregistrer et créer le lot</button>
        </section>
      </form>
    </>
  );
}
