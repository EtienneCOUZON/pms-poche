import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Back, Flash } from "@/components/ui";
import ProductForm from "@/components/ProductForm";

/** Nouvelle fiche produit : la fiche, puis ses points à surveiller. Juste après le démarrage (premiere=1), retour sur « Mes relevés ». */
export default async function NouvelleFiche({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string; premiere?: string }> }) {
  await requireUser();
  const m = await searchParams;
  const first = m.premiere === "1";
  return (
    <>
      {!first && <Back href="/recettes" label="Fiches produits" />}
      <h1>{first ? "Votre premier produit" : "Nouvelle fiche produit"}</h1>
      <Flash ok={m.ok} erreur={m.erreur} />
      <ProductForm first={first} submit={first ? "Valider" : "Créer la fiche"} />
      {first && <p className="hint" style={{ textAlign: "center" }}><Link href="/">Plus tard</Link></p>}
    </>
  );
}
