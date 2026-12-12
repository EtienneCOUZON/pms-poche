import { ALLERGENS } from "@/lib/ref";
import { DLC_WARNING, typeOf } from "@/lib/recipe-types";
import TypeSelect from "@/components/TypeSelect";

export type RecipeRow = {
  id?: number; name?: string; code?: string; ingredients?: string; allergens?: string; dlc_days?: number; dlc_type?: string;
  storage?: string; net_weight?: string; raw_milk?: number; category?: string;
};

/** Champs d'une recette (création et modification) */
export default function RecipeFields({ r = {}, prefill, first }: { r?: RecipeRow; prefill?: boolean; first?: boolean }) {
  const al = (r.allergens ?? "").split(",");
  const t = typeOf(r.category);
  return (
    <>
      {r.id && <input type="hidden" name="id" value={r.id} />}
      <label htmlFor="category">Type de recette</label>
      <TypeSelect value={r.category ?? ""} prefill={prefill} first={first} />
      {prefill && <p className="hint" style={{ marginTop: 4 }}>Le type remplit la durée de vie, les points critiques et les analyses courants, à ajuster.</p>}
      <label htmlFor="name">Nom du produit</label>
      <input id="name" name="name" defaultValue={r.name} placeholder="ex. Fromage frais nature" required />
      <div className="row">
        <div>
          <label htmlFor="code">Code lot (2 à 4 lettres)</label>
          <input id="code" name="code" defaultValue={r.code} placeholder="ex. FR" maxLength={4} />
        </div>
        <div>
          <label htmlFor="net_weight">Poids net</label>
          <input id="net_weight" name="net_weight" defaultValue={r.net_weight} placeholder="ex. 200 g, ou poids variable" />
        </div>
      </div>
      <div className="row">
        <div>
          <label htmlFor="dlc_days">Durée de vie (jours) <span className="star">*</span></label>
          <input id="dlc_days" name="dlc_days" type="number" min={0} max={3650} defaultValue={r.dlc_days ?? 7} required />
        </div>
        <div>
          <label htmlFor="dlc_type">Type de date</label>
          <select id="dlc_type" name="dlc_type" defaultValue={r.dlc_type ?? "DLC"}>
            <option value="DLC">DLC « à consommer jusqu&apos;au »</option>
            <option value="DDM">DDM « de préférence avant »</option>
          </select>
        </div>
      </div>
      <p className="dlcwarn"><span className="star">*</span> {DLC_WARNING}{t ? ` ${t.ref}` : ""}</p>
      <label htmlFor="ingredients">Ingrédients, dans l&apos;ordre de l&apos;étiquette</label>
      <textarea id="ingredients" name="ingredients" defaultValue={r.ingredients} placeholder="ex. Lait de brebis entier, ferments lactiques, présure, sel" />
      <label>Allergènes présents (mis en gras sur l&apos;étiquette)</label>
      <div className="chips">
        {ALLERGENS.map((a) => (
          <label key={a.key}>
            <input type="checkbox" name="allergens" value={a.key} defaultChecked={al.includes(a.key)} />
            {a.label}
          </label>
        ))}
      </div>
      <label htmlFor="storage">Conservation</label>
      <input id="storage" name="storage" defaultValue={r.storage ?? "À conserver entre 0 et +4 °C"} />
      <label className="check">
        <input type="checkbox" name="raw_milk" defaultChecked={!!r.raw_milk} />
        <span>Fabriqué au lait cru (mention obligatoire sur l&apos;étiquette)</span>
      </label>
    </>
  );
}
