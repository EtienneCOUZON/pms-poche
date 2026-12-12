import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Back, Flash } from "@/components/ui";
import ProductForm from "@/components/ProductForm";
import { RECIPE_TYPES, typeOf } from "@/lib/recipe-types";

/**
 * Nouvelle fiche produit. D'abord le type de recette ; la fiche s'ouvre ensuite préremplie :
 * durée de vie estimée, points critiques et analyses courants pour ce type. Le diagramme reste à ajouter.
 * Juste après le démarrage (premiere=1), retour sur « Mes relevés ».
 */
export default async function NouvelleFiche({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string; premiere?: string; type?: string }> }) {
  await requireUser();
  const m = await searchParams;
  const first = m.premiere === "1";
  const t = typeOf(m.type);
  const q = first ? "&premiere=1" : "";

  if (!t) {
    const groups = [...new Set(RECIPE_TYPES.map((x) => x.group))];
    return (
      <>
        {!first && <Back href="/recettes" label="Fiches produits" />}
        <h1>{first ? "Votre premier produit" : "Nouvelle fiche produit"}</h1>
        <p className="sub">Quel type de produit ? La fiche se remplit avec les valeurs courantes, à ajuster.</p>
        <Flash ok={m.ok} erreur={m.erreur} />
        {groups.map((g) => (
          <section key={g} className="card">
            <h2>{g}</h2>
            <div className="rl-list">
              {RECIPE_TYPES.filter((x) => x.group === g).map((x) => (
                <Link key={x.key} href={`/recettes/nouvelle?type=${x.key}${q}`} className="rl none">
                  <span className="tx"><b>{x.label}</b><span className="meta">{x.hint} · {x.dlc_type} {x.dlc_days} j *</span></span>
                  <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <p className="hint">* Durée de vie estimée, à vérifier, contrôler et déterminer par un laboratoire.</p>
        {first && <p className="hint" style={{ textAlign: "center" }}><Link href="/">Plus tard</Link></p>}
      </>
    );
  }

  return (
    <>
      <Back href={`/recettes/nouvelle${first ? "?premiere=1" : ""}`} label="Changer de type" />
      <h1>{first ? "Votre premier produit" : "Nouvelle fiche produit"}</h1>
      <p className="sub">{t.label}</p>
      <Flash ok={m.ok} erreur={m.erreur} />
      <ProductForm
        first={first}
        r={{ category: t.key, dlc_days: t.dlc_days, dlc_type: t.dlc_type, storage: t.storage, raw_milk: t.raw_milk ? 1 : 0 }}
        checks={t.checks.map((c) => ({ name: c.name, unit: c.unit, min_val: c.min ?? null, max_val: c.max ?? null }))}
        analyses={t.analyses.map((a) => ({ target_kind: a.kind, label: a.label, every_months: a.every, germs: a.germs }))}
        template={t.steps}
        submit={first ? "Valider" : "Créer la fiche"}
      />
      {first && <p className="hint" style={{ textAlign: "center" }}><Link href="/">Plus tard</Link></p>}
    </>
  );
}
