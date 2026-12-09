import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { fr, today } from "@/lib/dates";
import { addAnalysis } from "@/app/actions/saisies";
import { Author, CancelForm, CancelledNote, Flash, type Msg } from "@/components/ui";

type A = {
  id: number; lab: string; sampled_on: string; target: string; batch_code: string; germ: string; result: string; conform: number;
  report_ref: string; cancelled_at: string | null; cancel_reason: string | null;
};

export default async function Analyses({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const rows = await all<A>("SELECT * FROM analyses WHERE user_id = ? ORDER BY sampled_on DESC, id DESC LIMIT 100", [s.uid]);

  return (
    <>
      <h1>Analyses</h1>
      <p className="sub">Vos autocontrôles : produits finis, surfaces, lait cru, eau. Gardez aussi les rapports du laboratoire (3 ans).</p>
      <Flash {...m} />

      <section className="card">
        <h2>Nouveau résultat</h2>
        <form action={addAnalysis}>
          <div className="row">
            <div>
              <label htmlFor="sampled_on">Date de prélèvement</label>
              <input id="sampled_on" name="sampled_on" type="date" defaultValue={today()} />
            </div>
            <div>
              <label htmlFor="lab">Laboratoire</label>
              <input id="lab" name="lab" placeholder="ex. LDA 46" />
            </div>
          </div>
          <label htmlFor="target">Produit ou surface</label>
          <input id="target" name="target" placeholder="ex. Fromage frais, plan de travail, lait cru" required />
          <div className="row">
            <div>
              <label htmlFor="bc">N° de lot</label>
              <input id="bc" name="batch_code" placeholder="si produit" />
            </div>
            <div>
              <label htmlFor="germ">Germe recherché</label>
              <input id="germ" name="germ" list="germs" placeholder="ex. Listeria" required />
              <datalist id="germs">
                <option value="Listeria monocytogenes" />
                <option value="Salmonella" />
                <option value="E. coli" />
                <option value="Staphylocoques à coagulase positive" />
                <option value="Entérotoxines staphylococciques" />
                <option value="E. coli STEC" />
              </datalist>
            </div>
          </div>
          <label htmlFor="result">Résultat</label>
          <input id="result" name="result" placeholder="ex. non détecté dans 25 g, < 10 ufc/g" required />
          <label>Conclusion</label>
          <div className="seg">
            <label><input type="radio" name="conform" value="oui" defaultChecked /> Conforme</label>
            <label className="no"><input type="radio" name="conform" value="non" /> Non conforme</label>
          </div>
          <div className="row">
            <div>
              <label htmlFor="rr">N° du rapport</label>
              <input id="rr" name="report_ref" placeholder="facultatif" />
            </div>
            <div>
              <Author />
            </div>
          </div>
          <button className="btn" type="submit">Enregistrer le résultat</button>
        </form>
      </section>

      <section className="card">
        <h2>Historique</h2>
        {rows.length === 0 ? (
          <p className="meta">Aucune analyse enregistrée.</p>
        ) : (
          <ul className="list">
            {rows.map((a) => (
              <li key={a.id} className="block">
                <div className={a.cancelled_at ? "cancelled" : ""} style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <span>
                    <b>{a.germ}</b> · {a.target}
                    <div className="meta">
                      {fr(a.sampled_on)}{a.batch_code ? ` · lot ${a.batch_code}` : ""} · {a.result}{a.lab ? ` · ${a.lab}` : ""}{a.report_ref ? ` · rapport ${a.report_ref}` : ""}
                    </div>
                  </span>
                  <span className={a.conform ? "pill" : "pill bad"}>{a.conform ? "Conforme" : "Non conforme"}</span>
                </div>
                <CancelledNote at={a.cancelled_at} reason={a.cancel_reason} />
                {!a.cancelled_at && <CancelForm table="analyses" id={a.id} back="/analyses" />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
