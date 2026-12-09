import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { fr } from "@/lib/dates";
import { ALLERGENS, ovalMark } from "@/lib/ref";
import PrintButton from "@/components/PrintButton";
import "./etiquette.css";

type Lot = {
  id: number; code: string; dlc: string; name: string; ingredients: string; allergens: string; storage: string; dlc_type: string;
  net_weight: string; raw_milk: number; recipe_id: number;
};
type U = { farm_name: string; address: string; statut: string; agrement: string };

/** Ingrédients avec les allergènes en gras (règlement INCO 1169/2011) */
function Ingredients({ text, keys }: { text: string; keys: string[] }) {
  const sel = ALLERGENS.filter((a) => keys.includes(a.key));
  const words = sel.flatMap((a) => a.words).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = words.length ? text.split(new RegExp(`(${words.join("|")})`, "gi")) : [text];
  const found = sel.filter((a) => a.words.some((w) => text.toLowerCase().includes(w.toLowerCase())));
  const missing = sel.filter((a) => !found.includes(a));
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <b key={i}>{p.toUpperCase()}</b> : <span key={i}>{p}</span>))}
      {missing.length > 0 && (
        <>
          {". "}Contient : <b>{missing.map((a) => a.label.toUpperCase()).join(", ")}</b>
        </>
      )}
    </>
  );
}

export default async function Etiquette({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireUser();
  const { id } = await params;
  const lot = await one<Lot>(
    `SELECT b.id, b.code, b.dlc, r.id AS recipe_id, r.name, r.ingredients, r.allergens, r.storage, r.dlc_type, r.net_weight, r.raw_milk
     FROM batches b JOIN recipes r ON r.id = b.recipe_id WHERE b.id = ? AND b.user_id = ? AND b.cancelled_at IS NULL`,
    [Number(id), s.uid],
  );
  if (!lot) notFound();
  const u = (await one<U>("SELECT farm_name, address, statut, agrement FROM users WHERE id = ?", [s.uid]))!;

  // Mentions obligatoires : on bloque l'impression s'il en manque une
  const missing: { what: string; href: string }[] = [];
  if (!lot.ingredients) missing.push({ what: "la liste des ingrédients", href: `/recettes/${lot.recipe_id}` });
  if (!lot.net_weight) missing.push({ what: "le poids net (ou « poids variable »)", href: `/recettes/${lot.recipe_id}` });
  if (!u.address) missing.push({ what: "l'adresse de la ferme", href: "/atelier" });
  if (u.statut === "agree" && !u.agrement) missing.push({ what: "le numéro d'agrément", href: "/atelier" });

  const keys = lot.allergens.split(",").filter(Boolean);
  const mark = u.statut === "agree" ? ovalMark(u.agrement) : "";
  const label = (
    <div className="lbl">
      <div className="lbl-head">
        <div className="lbl-name">{lot.name}</div>
        {mark && <div className="lbl-oval">{mark}</div>}
      </div>
      <div className="lbl-ing">
        Ingrédients : <Ingredients text={lot.ingredients} keys={keys} />
        {lot.raw_milk ? <b>. Fabriqué au lait cru</b> : null}
      </div>
      <div className="lbl-dlc">
        {lot.dlc_type === "DDM" ? "À consommer de préférence avant le" : "À consommer jusqu'au"} <b>{fr(lot.dlc)}</b>
      </div>
      <div className="lbl-foot">
        <span>Lot <b>{lot.code}</b></span>
        <span>Poids net : {lot.net_weight}</span>
      </div>
      <div className="lbl-small">{lot.storage}</div>
      <div className="lbl-small">{u.farm_name} – {u.address.replace(/\s*\r?\n\s*/g, ", ")}</div>
    </div>
  );

  return (
    <>
      <div className="lbl-bar no-print">
        <Link href={`/lots/${lot.id}`}>← Retour au lot {lot.code}</Link>
        {missing.length > 0 ? (
          <div className="flash err" style={{ marginTop: 12 }}>
            Impression impossible : il manque {missing.map((m, i) => (
              <span key={i}>{i > 0 ? ", " : ""}<Link href={m.href}>{m.what}</Link></span>
            ))}.
          </div>
        ) : (
          <>
            <p>Planche A4 de 24 étiquettes (70 × 37 mm). Dans la fenêtre d&apos;impression : format <b>A4</b>, marges <b>aucune</b>, échelle <b>100 %</b>.</p>
            <PrintButton label="Imprimer la planche" />
          </>
        )}
      </div>
      {missing.length === 0 && (
        <div className="sheet">
          {Array.from({ length: 24 }, (_, i) => (
            <div key={i}>{label}</div>
          ))}
        </div>
      )}
    </>
  );
}
