import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { num } from "@/lib/dates";
import { addEquipment, archiveEquipment } from "@/app/actions/saisies";
import { Back, Flash, type Msg } from "@/components/ui";
import TempInput from "@/components/TempInput";

/** Plan de maîtrise des températures : les enceintes et leurs limites. Chacune est à relever chaque jour. */
export default async function PlanTemperatures({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const eqs = await all<{ id: number; name: string; min_temp: number; max_temp: number; description: string }>(
    "SELECT id, name, min_temp, max_temp, description FROM equipment WHERE user_id = ? AND archived = 0 ORDER BY name",
    [s.uid],
  );
  const ret = "/plan/temperatures";
  return (
    <>
      <Back href="/plan" label="Mon plan" />
      <h1>Maîtrise des températures</h1>
      <p className="sub">Chaque enceinte est à relever une fois par jour.</p>
      <Flash {...m} />

      <section className="card">
        <h2>Mes enceintes</h2>
        {eqs.length === 0 ? (
          <p className="meta">Aucune enceinte.</p>
        ) : (
          <ul className="list">
            {eqs.map((e) => (
              <li key={e.id}>
                <span><b>{e.name}</b><div className="meta">{num(e.min_temp)} à {num(e.max_temp)} °C{e.description ? ` · ${e.description}` : ""}</div></span>
                <form action={archiveEquipment}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="back" value={ret} />
                  <button className="linkbtn" type="submit">Retirer</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Ajouter une enceinte</h2>
        <form action={addEquipment}>
          <input type="hidden" name="back" value={ret} />
          <label htmlFor="eq-name">Nom</label>
          <input id="eq-name" name="name" placeholder="ex. Cave d'affinage, vitrine, congélateur" required />
          <div className="row">
            <div>
              <label htmlFor="min">Mini (°C)</label>
              <TempInput id="min" name="min_temp" placeholder="0" required />
            </div>
            <div>
              <label htmlFor="max">Maxi (°C)</label>
              <TempInput id="max" name="max_temp" placeholder="4" required />
            </div>
          </div>
          <label htmlFor="eq-desc">Description</label>
          <input id="eq-desc" name="description" placeholder="facultatif" />
          <p className="hint">Froid négatif de 10 m³ ou plus : enregistrement continu obligatoire.</p>
          <button className="btn" type="submit">Ajouter au plan</button>
        </form>
      </section>
    </>
  );
}
