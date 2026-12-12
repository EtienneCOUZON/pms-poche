import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Back, Flash } from "@/components/ui";
import ProductForm from "@/components/ProductForm";
import { typeOf } from "@/lib/recipe-types";

type Q = { ok?: string; erreur?: string; premiere?: string; type?: string; nom?: string; code?: string; poids?: string; ing?: string };

/**
 * Nouvelle fiche produit, ouverte directement. Le champ « Type de recette » préremplit la fiche :
 * durée de vie estimée, points critiques et analyses courants pour ce type ; le diagramme reste à ajouter.
 * Juste après le démarrage (premiere=1), retour sur « Mes relevés ».
 */
export default async function NouvelleFiche({ searchParams }: { searchParams: Promise<Q> }) {
  await requireUser();
  const m = await searchParams;
  const first = m.premiere === "1";
  const t = typeOf(m.type);

  return (
    <>
      {!first && <Back href="/recettes" label="Fiches produits" />}
      <h1>{first ? "Votre premier produit" : "Nouvelle fiche produit"}</h1>
      <Flash ok={m.ok} erreur={m.erreur} />
      <ProductForm
        key={t?.key ?? "aucun"}
        first={first}
        prefill
        r={{
          name: m.nom, code: m.code, net_weight: m.poids, ingredients: m.ing,
          ...(t ? { category: t.key, dlc_days: t.dlc_days, dlc_type: t.dlc_type, storage: t.storage, raw_milk: t.raw_milk ? 1 : 0 } : {}),
        }}
        checks={t ? t.checks.map((c) => ({ name: c.name, unit: c.unit, min_val: c.min ?? null, max_val: c.max ?? null })) : []}
        analyses={t ? t.analyses.map((a) => ({ target_kind: a.kind, label: a.label, every_months: a.every, germs: a.germs })) : []}
        template={t?.steps ?? []}
        submit={first ? "Valider" : "Créer la fiche"}
      />
      {first && <p className="hint" style={{ textAlign: "center" }}><Link href="/">Plus tard</Link></p>}
    </>
  );
}
