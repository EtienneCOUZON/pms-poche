import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { IMPORT_CATS } from "@/lib/import-defs";
import { Back } from "@/components/ui";

/** Importer des relevés précédents : choix de la catégorie */
export default async function Importer() {
  await requireUser();
  const groups = [...new Set(IMPORT_CATS.map((c) => c.group))];
  return (
    <>
      <Back href="/menu" label="Menu" />
      <h1>Importer des relevés précédents</h1>
      <p className="sub">
        Reprenez vos anciens registres : saisissez-les un par un avec leur date, ou importez un fichier Excel. Choisissez d&apos;abord ce que vous importez.
      </p>
      {groups.map((g) => (
        <section key={g} className="menu-group">
          <h2>{g}</h2>
          <div className="tiles">
            {IMPORT_CATS.filter((c) => c.group === g).map((c) => (
              <Link key={c.key} href={`/importer/${c.key}`} className="tile">
                <b>{c.label}</b>
                <span>{c.desc}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="hint">
        Pour la traçabilité, importez dans l&apos;ordre : entrées, puis lots, puis ventes (une vente se rattache à un lot déjà présent).
      </p>
    </>
  );
}
