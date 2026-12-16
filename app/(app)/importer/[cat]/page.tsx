import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/dates";
import { catOf, type Field } from "@/lib/import-defs";
import { refItems } from "@/lib/import";
import { importOne } from "@/app/actions/import";
import { Author, Back, Flash } from "@/components/ui";
import TempInput from "@/components/TempInput";
import ImportFile from "@/components/ImportFile";

type Item = { id: number; name: string; code?: string };

const REF_WHERE: Record<string, { href: string; t: string }> = {
  equipment: { href: "/plan/temperatures", t: "Mon plan → Maîtrise des températures" },
  instrument: { href: "/mesures", t: "Mesures de contrôle" },
  recipe: { href: "/recettes/nouvelle", t: "Fiches produits" },
};

/** Un champ du formulaire « un par un » */
function Input({ f, refs }: { f: Field; refs: Record<string, Item[]> }) {
  const id = `imp-${f.key}`;
  const name = `f_${f.key}`;
  const lab = (
    <label htmlFor={id}>
      {f.label}
      {f.required ? "" : <span className="meta"> (facultatif)</span>}
    </label>
  );
  const hint = f.hint ? <span className="hint">{f.hint}</span> : null;
  if (f.type === "bool") {
    return (
      <>
        <label>{f.label}</label>
        <div className="seg">
          <label><input type="radio" name={name} value="oui" defaultChecked /> Oui</label>
          <label className="no"><input type="radio" name={name} value="non" /> Non</label>
        </div>
      </>
    );
  }
  if (f.type === "date") return <>{lab}<input id={id} name={name} type="date" max={today()} required={f.required} defaultValue={f.required ? today() : undefined} />{f.required ? null : hint}</>;
  if (f.type === "time") return <>{lab}<input id={id} name={name} type="time" />{hint}</>;
  if (f.type === "choice") {
    return (
      <>
        {lab}
        <select id={id} name={name} defaultValue="">
          <option value="">{f.required ? "Choisir…" : "—"}</option>
          {Object.entries(f.choices ?? {}).map(([k, l]) => (
            <option key={k} value={k}>{l}</option>
          ))}
        </select>
      </>
    );
  }
  if (f.type === "ref") {
    const items = refs[f.key] ?? [];
    const w = REF_WHERE[f.ref!];
    if (!items.length) return <>{lab}<p className="flash err">Rien à choisir : ajoutez-en d&apos;abord dans <Link href={w.href}>{w.t}</Link>.</p></>;
    return (
      <>
        {lab}
        <select id={id} name={name} required defaultValue="">
          <option value="" disabled>Choisir…</option>
          {items.map((i) => (
            <option key={i.id} value={`@${i.id}`}>{i.name}</option>
          ))}
        </select>
      </>
    );
  }
  if (f.key === "niveau") {
    return (
      <>
        {lab}
        <select id={id} name={name} defaultValue="1">
          <option value="1">1 · écart rattrapé</option>
          <option value="2">2 · à signaler</option>
          <option value="3">3 · alerte</option>
        </select>
      </>
    );
  }
  if (f.type === "number") return <>{lab}<TempInput id={id} name={name} required={f.required} />{hint}</>;
  return <>{lab}<input id={id} name={name} required={f.required} />{hint}</>;
}

/** Importer une catégorie : un par un, ou fichier Excel */
export default async function ImporterCat({ params, searchParams }: { params: Promise<{ cat: string }>; searchParams: Promise<{ mode?: string; ok?: string; erreur?: string }> }) {
  const s = await requireUser();
  const { cat } = await params;
  const sp = await searchParams;
  const def = catOf(cat);
  if (!def) notFound();
  const file = sp.mode === "fichier";
  const refs: Record<string, Item[]> = {};
  for (const f of def.fields) {
    if (f.type === "ref" && f.ref) refs[f.key] = (await refItems(s.uid, f.ref)).map((i) => ({ id: Number(i.id), name: String(i.name), ...(i.code ? { code: String(i.code) } : {}) }));
  }
  return (
    <>
      <Back href="/importer" label="Importer" />
      <h1>{def.label}</h1>
      <p className="sub">Relevés précédents, enregistrés à leur date d&apos;origine.</p>
      <nav className="seglist" aria-label="Mode d'import">
        <Link href={`/importer/${cat}`} className={file ? "" : "on"}>Un par un</Link>
        <Link href={`/importer/${cat}?mode=fichier`} className={file ? "on" : ""}>Fichier Excel</Link>
      </nav>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      {file ? (
        <ImportFile cat={cat} refs={refs} />
      ) : (
        <form action={importOne} className="card">
          <input type="hidden" name="cat" value={cat} />
          {def.fields.filter((f) => f.key !== "auteur").map((f) => (
            <Input key={f.key} f={f} refs={refs} />
          ))}
          {def.fields.some((f) => f.key === "auteur") && <Author id="imp-auteur" />}
          <button className="btn" type="submit">Enregistrer à cette date</button>
        </form>
      )}
    </>
  );
}
