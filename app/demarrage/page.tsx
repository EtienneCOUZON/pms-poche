import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { FILIERES, FREQUENCES, INSTRUMENT_KINDS, SELLS_TO, TEAM_SIZES } from "@/lib/ref";
import { getProfile, profileTitle, statutNote } from "@/lib/profile";
import { EVERY_LABEL, FLEX_SEUILS, STATUT_CARD, defaultsFor, isVegetalOnly, stepsFor } from "@/lib/onboarding";
import { finishOnboarding, saveActivite, saveEtapes, saveFilieres } from "@/app/actions/plan";
import { Flash, type Msg } from "@/components/ui";
import DynList from "@/components/DynList";

/* Encadrés de l'étape 4 : champs aux noms répétés (lus dans l'ordre), sans identifiant pour pouvoir être dupliqués */
const fr = (n: number) => String(n).replace(".", ",");

function EqRow({ name = "", min = 0, max = 4, desc = "" }: { name?: string; min?: number; max?: number; desc?: string }) {
  return (
    <>
      <input className="vname" name="eq_name" defaultValue={name} placeholder="ex. Cave d'affinage" aria-label="Nom de l'enceinte" />
      <div className="row">
        <label>Mini (°C)<input name="eq_min" inputMode="decimal" defaultValue={fr(min)} /></label>
        <label>Maxi (°C)<input name="eq_max" inputMode="decimal" defaultValue={fr(max)} /></label>
      </div>
      <input className="vdesc" name="eq_desc" defaultValue={desc} placeholder="Description (facultatif)" aria-label="Description" />
    </>
  );
}

function ClRow({ zone = "", freq = "jour", desc = "" }: { zone?: string; freq?: string; desc?: string }) {
  return (
    <>
      <input className="vname" name="cl_zone" defaultValue={zone} placeholder="ex. Murs de la fromagerie" aria-label="Zone à nettoyer" />
      <select name="cl_freq" defaultValue={freq} aria-label="Fréquence">
        {Object.entries(FREQUENCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="vdesc" name="cl_desc" defaultValue={desc} placeholder="Description (facultatif)" aria-label="Description" />
    </>
  );
}

function InRow({ name = "", kind = "thermometre", tol = 1, freq = "mois", desc = "" }: { name?: string; kind?: string; tol?: number; freq?: string; desc?: string }) {
  return (
    <>
      <input className="vname" name="in_name" defaultValue={name} placeholder="ex. Thermomètre sonde" aria-label="Instrument" />
      <div className="row">
        <label>Type
          <select name="in_kind" defaultValue={kind}>
            {Object.entries(INSTRUMENT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>Écart toléré<input name="in_tol" inputMode="decimal" defaultValue={fr(tol)} /></label>
      </div>
      <label>Contrôle
        <select name="in_freq" defaultValue={freq}><option value="mois">Chaque mois</option><option value="utilisation">Avant chaque utilisation</option></select>
      </label>
      <input className="vdesc" name="in_desc" defaultValue={desc} placeholder="Description (facultatif)" aria-label="Description" />
    </>
  );
}

function AnRow({ label = "", kind = "produit", germs = "", every = 1, desc = "" }: { label?: string; kind?: string; germs?: string; every?: number; desc?: string }) {
  return (
    <>
      <input className="vname" name="an_label" defaultValue={label} placeholder="ex. Analyse des yaourts" aria-label="Analyse" />
      <input type="hidden" name="an_kind" value={kind} />
      <input type="hidden" name="an_germs" value={germs} />
      <select name="an_every" defaultValue={String(every)} aria-label="Fréquence">
        {Object.entries(EVERY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <input className="vdesc" name="an_desc" defaultValue={desc} placeholder="Description (facultatif)" aria-label="Description" />
    </>
  );
}

const FILIERE_HINT: Record<string, string> = {
  lait: "Fromages, yaourts, crème, beurre, lait",
  viande: "Viande fraîche, charcuterie, volaille, plats cuisinés",
  oeufs: "Œufs coquille de votre élevage, emballés pour la vente",
  vegetal: "Confitures, conserves de légumes, jus, farine",
  autre: "Miel, escargots, poisson…",
};
const FILIERE_LABEL: Record<string, string> = { lait: "Lait et fromages", viande: "Viande et charcuterie", oeufs: "Œufs", vegetal: "Produits végétaux", autre: "Autre" };
const SELLS_HINT: Record<string, string> = {
  particuliers: "Ferme, marchés, AMAP, vente en ligne aux particuliers",
  proches: "Magasins, restaurants, cantines, épiceries",
  gros: "Grossistes, centrales, Rungis, grande distribution, export",
};
const N_STEPS = 4;

/** Mise en place du PMS, sans menu : 1. produits · 2. activité · 3. étapes recommandées · 4. valeurs de départ du secteur */
export default async function Demarrage({ searchParams }: { searchParams: Promise<{ etape?: string; refaire?: string } & Awaited<Msg>> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const p = await getProfile(s.uid);
  if (p.onboarded && !sp.refaire) redirect("/");
  const step = Math.min(N_STEPS, Math.max(1, Number(sp.etape) || 1));
  // On ne saute pas une étape : sans réponses, retour à la précédente
  if (step >= 2 && p.filieres.length === 0) redirect("/demarrage?etape=1" + (sp.refaire ? "&refaire=1" : ""));
  if (step >= 3 && !p.sellsTo) redirect("/demarrage?etape=2" + (sp.refaire ? "&refaire=1" : ""));
  const re = sp.refaire ? "&refaire=1" : "";

  const Head = ({ n }: { n: number }) => (
    <>
      <div className="logo" style={{ margin: "6px 0 10px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={34} height={39} className="m" />
        <span className="t">Mon PMS <span>(Ecla Études)</span></span>
      </div>
      <span className="pill">Mise en place de votre PMS</span>
      <p className="meta" style={{ margin: "10px 0 0" }}>Étape {n} sur {N_STEPS}</p>
      <div className="steps" aria-hidden="true">
        {Array.from({ length: N_STEPS }, (_, i) => i + 1).map((i) => <i key={i} className={i <= n ? "on" : ""} />)}
      </div>
    </>
  );

  /* ---------- 1. Que transformez-vous ? ---------- */
  if (step === 1) {
    return (
      <main className="auth">
        <Head n={1} />
        <h1>Bienvenue</h1>
        <p className="sub">Quelques questions pour mettre en place votre PMS. Vos réponses décident de votre statut sanitaire (déclaration, dérogation ou agrément) et de ce que vous devez écrire.</p>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <form action={saveFilieres}>
          <h2>Que transformez-vous ?</h2>
          <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>Plusieurs réponses possibles</p>
          {Object.keys(FILIERES).map((k) => (
            <div key={k} className="choice">
              <label>
                <input type="checkbox" name="filieres" value={k} defaultChecked={p.filieres.includes(k)} />
                <span>{FILIERE_LABEL[k] ?? FILIERES[k]}<small>{FILIERE_HINT[k]}</small></span>
              </label>
            </div>
          ))}
          <button className="btn" type="submit">Suivant</button>
        </form>
      </main>
    );
  }

  /* ---------- 2. Votre activité : clients, limites, équipe, flexibilité ---------- */
  if (step === 2) {
    const veg = isVegetalOnly(p.filieres);
    const animal = p.filieres.some((k) => k !== "vegetal");
    return (
      <main className="auth">
        <Head n={2} />
        <Link href={`/demarrage?etape=1&refaire=1`} className="back-link">← Retour</Link>
        <h1>Votre activité</h1>
        <p className="sub">C&apos;est ce qui décide si vous avez besoin d&apos;un agrément, et si votre PMS peut être allégé.</p>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <form action={saveActivite}>
          {veg ? (
            <section className="card soft">
              <b>Produits végétaux : pas d&apos;agrément</b>
              <p className="meta" style={{ margin: "4px 0 0" }}>L&apos;agrément ne concerne que les produits d&apos;origine animale. Vous pouvez vendre à tous vos clients, sans limite de distance ni de volume.</p>
              <input type="hidden" name="sells_to" value={p.sellsTo || "particuliers"} />
            </section>
          ) : (
            <>
              <h2>À qui vendez-vous ?</h2>
              {Object.entries(SELLS_TO).map(([k, label]) => (
                <div key={k} className="choice">
                  <label>
                    <input type="radio" name="sells_to" value={k} defaultChecked={p.sellsTo === k} required />
                    <span>{label}<small>{SELLS_HINT[k]}</small></span>
                  </label>
                </div>
              ))}
              {animal && !p.filieres.includes("oeufs") && (
                <div className="cond">
                  <h2 style={{ marginTop: 18 }}>Restez-vous dans les limites de la dérogation ?</h2>
                  <div className="choice"><label><input type="radio" name="limits" value="oui" defaultChecked={p.limitsOk} /><span>Oui<small>Moins de 80 km, sous les plafonds par semaine, produit autorisé</small></span></label></div>
                  <div className="choice"><label><input type="radio" name="limits" value="non" defaultChecked={!p.limitsOk} /><span>Non, ou produit exclu<small>Viande hachée, produits au lait cru ou à l&apos;œuf cru non traités…</small></span></label></div>
                </div>
              )}
            </>
          )}

          <h2 style={{ marginTop: 18 }}>Combien de personnes dans l&apos;atelier ?</h2>
          <div className="row3">
            {Object.entries(TEAM_SIZES).map(([k, label]) => (
              <div key={k} className="choice" style={{ margin: 0 }}>
                <label style={{ justifyContent: "center", padding: 12 }}>
                  <input type="radio" name="team_size" value={k} defaultChecked={p.teamSize === k} required style={{ display: "none" }} />
                  {label}
                </label>
              </div>
            ))}
          </div>

          <h2 style={{ marginTop: 18 }}>Êtes-vous en flexibilité ?</h2>
          <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>
            La flexibilité allège le PMS, quel que soit le statut. Elle vaut sous ces seuils annuels :
          </p>
          <ul className="list" style={{ marginBottom: 10 }}>
            {p.filieres.map((k) => (
              <li key={k}><span><b>{FILIERE_LABEL[k] ?? FILIERES[k]}</b><div className="meta">{FLEX_SEUILS[k]}</div></span></li>
            ))}
          </ul>
          <div className="choice"><label><input type="radio" name="flex" value="oui" defaultChecked={p.flex} /><span>Oui, je suis sous les seuils<small>PMS allégé, appuyé sur le guide de votre filière</small></span></label></div>
          <div className="choice"><label><input type="radio" name="flex" value="non" defaultChecked={!p.flex} /><span>Non, ou je ne sais pas<small>PMS complet</small></span></label></div>
          <button className="btn" type="submit">Suivant</button>
        </form>
      </main>
    );
  }

  /* ---------- 3. Les étapes recommandées pour votre PMS ---------- */
  if (step === 3) {
    const card = STATUT_CARD[p.statut] ?? STATUT_CARD.remise_directe;
    const steps = stepsFor(p.statut, p.flex);
    const saved = await all<{ step_key: string; status: string }>("SELECT step_key, status FROM setup_steps WHERE user_id = ?", [s.uid]);
    const state = new Map(saved.map((r) => [r.step_key, r.status]));
    const title = profileTitle({ filieres: p.filieres, statut: p.statut, teamSize: p.teamSize });
    return (
      <main className="auth">
        <Head n={3} />
        <Link href={`/demarrage?etape=2&refaire=1`} className="back-link">← Retour</Link>
        <h1>Les étapes pour votre PMS</h1>
        <section className="panel">
          <span className="pill">{card.tech} · {p.flex ? "PMS allégé" : "PMS complet"}</span>
          <h2 style={{ color: "#fff", margin: 0 }}>{title}</h2>
          <p>{card.text}</p>
        </section>
        <p className="meta" style={{ margin: "0 0 12px" }}>{statutNote(p.statut)}</p>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <form action={saveEtapes}>
          <h2>À réaliser</h2>
          <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>
            Nous avons coché les étapes recommandées pour votre statut. Décochez celles que vous avez déjà faites : vous les retrouverez dans « Mon plan ».
          </p>
          {steps.map((st) => (
            <div key={st.key} className="choice">
              <label>
                <input type="checkbox" name="steps" value={st.key} defaultChecked={state.get(st.key) !== "done"} />
                <span>{st.label}{st.hint && <small>{st.hint}</small>}</span>
              </label>
            </div>
          ))}
          <button className="btn" type="submit">Suivant</button>
        </form>
      </main>
    );
  }

  /* ---------- 4. Valeurs de départ du secteur, modifiables ---------- */
  const d = defaultsFor(p.filieres, p.flex);
  return (
    <main className="auth">
      <Head n={4} />
      <Link href={`/demarrage?etape=3&refaire=1`} className="back-link">← Retour</Link>
      <h1>Vos valeurs de départ</h1>
      <p className="sub">Pré-rempli avec les valeurs recommandées pour votre secteur. Ajustez-les, retirez avec la croix, ajoutez avec « + Ajouter ».</p>
      <Flash ok={sp.ok} erreur={sp.erreur} />
      <form action={finishOnboarding}>
        <h2>Températures à relever</h2>
        <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>Chaque enceinte reçoit aussi un thermomètre à contrôler chaque mois.</p>
        <DynList
          add="Ajouter une enceinte"
          items={d.equipment.map((e) => <EqRow key={e.name} name={e.name} min={e.min} max={e.max} desc={e.hint} />)}
          blank={<EqRow />}
        />

        <h2 style={{ marginTop: 18 }}>Plan de nettoyage</h2>
        <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>Quoi, et à quelle fréquence.</p>
        <DynList
          add="Ajouter un nettoyage"
          items={d.cleaning.map((c) => <ClRow key={c.zone} zone={c.zone} freq={c.freq} desc={[c.product, c.method].filter(Boolean).join(" · ")} />)}
          blank={<ClRow />}
        />

        <h2 style={{ marginTop: 18 }}>Instruments de mesure</h2>
        <DynList
          add="Ajouter un instrument"
          items={d.instruments.map((n) => <InRow key={n.name} name={n.name} kind={n.kind} tol={n.tol} freq={n.freq} desc={n.hint} />)}
          blank={<InRow />}
        />

        <h2 style={{ marginTop: 18 }}>Plan d&apos;analyses</h2>
        <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>Fréquences courantes pour un petit atelier : à adapter avec votre laboratoire. Après un mauvais résultat, on renforce.</p>
        <DynList
          add="Ajouter une analyse"
          items={d.analysis.map((a) => <AnRow key={a.label} label={a.label} kind={a.kind} germs={a.germs} every={a.every} desc={[a.germs, a.hint].filter(Boolean).join(" · ")} />)}
          blank={<AnRow />}
        />
        {p.filieres.length === 1 && p.filieres[0] === "oeufs" && (
          <p className="meta">Œufs coquille : pas d&apos;analyse en routine. La maîtrise passe par l&apos;élevage, le mirage et l&apos;état des coquilles.</p>
        )}

        <input type="hidden" name="next" value="recette" />
        <button className="btn" type="submit">Commencer</button>
      </form>
    </main>
  );
}
