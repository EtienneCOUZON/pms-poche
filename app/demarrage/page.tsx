import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { FILIERES, SELLS_TO, TEAM_SIZES, VOLUMES } from "@/lib/ref";
import { getProfile, profileTitle, statutNote, suggestMode, suggestStatut } from "@/lib/profile";
import { finishOnboarding, saveActivite, saveFilieres } from "@/app/actions/plan";
import { Flash, type Msg } from "@/components/ui";

const FILIERE_HINT: Record<string, string> = {
  lait: "Fromages, yaourts, crème, beurre",
  viande: "Découpe, saucisserie, plats cuisinés",
  oeufs: "Centre d'emballage",
  vegetal: "Confitures, jus, conserves",
  autre: "Miel, farine, escargots…",
};
const FILIERE_LABEL: Record<string, string> = { lait: "Lait et fromages", viande: "Viande et charcuterie", oeufs: "Œufs", vegetal: "Fruits et légumes", autre: "Autre" };
const SELLS_HINT: Record<string, string> = {
  particuliers: "Ferme, marché, paniers, vente en ligne",
  proches: "Moins de 80 km, en petites quantités",
  gros: "Plateformes, centrales, plus de 80 km",
};

/** Démarrage : 3 étapes (filière, activité, profil et mode). Les réponses choisissent le mode d'affichage et les modèles de départ. */
export default async function Demarrage({ searchParams }: { searchParams: Promise<{ etape?: string; refaire?: string } & Awaited<Msg>> }) {
  const s = await requireUser();
  const sp = await searchParams;
  const p = await getProfile(s.uid);
  if (p.onboarded && !sp.refaire) redirect("/");
  const step = Math.min(3, Math.max(1, Number(sp.etape) || 1));

  const Head = ({ n }: { n: number }) => (
    <>
      <div className="logo" style={{ margin: "6px 0 14px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={34} height={39} className="m" />
        <span className="t">Mon PMS <span>(Ecla Études)</span></span>
      </div>
      <p className="meta" style={{ margin: 0 }}>Étape {n} sur 3</p>
      <div className="steps" aria-hidden="true">
        {[1, 2, 3].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}
      </div>
    </>
  );

  if (step === 1) {
    return (
      <main className="auth">
        <Head n={1} />
        <h1>Bienvenue</h1>
        <p className="sub">Trois questions pour préparer votre PMS. Vous pourrez tout changer ensuite.</p>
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
          <button className="btn" type="submit">Continuer</button>
        </form>
      </main>
    );
  }

  if (step === 2) {
    return (
      <main className="auth">
        <Head n={2} />
        <Link href="/demarrage?etape=1&refaire=1" className="back-link">← Retour</Link>
        <h1>Votre activité</h1>
        <p className="sub">C&apos;est ce qui décide de votre statut sanitaire et de ce que vous devez écrire.</p>
        <Flash ok={sp.ok} erreur={sp.erreur} />
        <form action={saveActivite}>
          <h2>À qui vendez-vous ?</h2>
          {Object.entries(SELLS_TO).map(([k, label]) => (
            <div key={k} className="choice">
              <label>
                <input type="radio" name="sells_to" value={k} defaultChecked={p.sellsTo === k} required />
                <span>{label}<small>{SELLS_HINT[k]}</small></span>
              </label>
            </div>
          ))}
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
          {p.filieres.includes("lait") && (
            <>
              <h2 style={{ marginTop: 18 }}>Combien transformez-vous ?</h2>
              <p className="hint" style={{ marginTop: -6, marginBottom: 10 }}>Lait par semaine, en moyenne</p>
              <div className="row3">
                {Object.entries(VOLUMES).map(([k, label]) => (
                  <div key={k} className="choice" style={{ margin: 0 }}>
                    <label style={{ justifyContent: "center", padding: 12 }}>
                      <input type="radio" name="volume" value={k} defaultChecked={p.volume === k} style={{ display: "none" }} />
                      {label}
                    </label>
                  </div>
                ))}
              </div>
            </>
          )}
          <button className="btn" type="submit">Voir mon profil</button>
        </form>
      </main>
    );
  }

  // Étape 3 : profil et mode
  const statut = suggestStatut(p.sellsTo);
  const mode = suggestMode(statut, p.teamSize, p.volume);
  const eq = await all<{ n: number }>("SELECT COUNT(*) AS n FROM equipment WHERE user_id = ? AND archived = 0", [s.uid]);
  const title = profileTitle({ filieres: p.filieres, statut, teamSize: p.teamSize });
  const items = [
    { t: `${Math.max(2, Number(eq[0]?.n ?? 0))} enceintes froides`, d: "Chambre froide, frigo à lait" },
    { t: "Plan de nettoyage", d: "6 tâches types" },
    { t: "Contrôle des instruments", d: "Thermomètres, pH-mètre" },
  ];
  return (
    <main className="auth">
      <Head n={3} />
      <Link href="/demarrage?etape=2&refaire=1" className="back-link">← Retour</Link>
      <h1>Votre profil</h1>
      <section className="panel">
        <span className="pill">{mode === "simplifie" ? "Mode simplifié conseillé" : "Mode complet conseillé"}</span>
        <h2 style={{ color: "#fff", margin: 0 }}>{title}</h2>
        <p>{statutNote(statut)}</p>
      </section>
      <section className="card">
        <h2>{mode === "simplifie" ? "Mode simplifié" : "Mode complet"}</h2>
        {mode === "simplifie" ? (
          <>
            <p className="meta" style={{ marginTop: -4 }}>Vous ne voyez que ce qui est obligatoire pour vous.</p>
            <p><b>Affichés :</b> fabrication et points critiques, températures, non-conformités, analyses, lots, étiquettes.</p>
            <p className="meta"><b>Masqués :</b> nettoyage et mesures de contrôle (conseillés), bilan de lot, rendement, inventaire.</p>
          </>
        ) : (
          <p className="meta" style={{ marginTop: -4 }}>Tout est affiché : nettoyage, mesures de contrôle, bilan de lot, rendement et inventaire.</p>
        )}
      </section>
      <section className="card">
        <h2>On prépare votre plan</h2>
        <p className="meta" style={{ marginTop: -4 }}>Modèles pour votre activité, à ajuster.</p>
        <ul className="list">
          {items.map((i) => (
            <li key={i.t}><span><b>{i.t}</b><div className="meta">{i.d}</div></span><span className="pill">Prêt</span></li>
          ))}
          <li><span><b>Fiche produit à créer</b><div className="meta">Votre premier produit</div></span><span className="pill todo">À faire</span></li>
        </ul>
      </section>
      <form action={finishOnboarding}>
        <input type="hidden" name="mode" value={mode} />
        <input type="hidden" name="next" value="recette" />
        <button className="btn" type="submit">Commencer</button>
      </form>
      <form action={finishOnboarding}>
        <input type="hidden" name="mode" value={mode === "simplifie" ? "complet" : "simplifie"} />
        <button className="btn ghost" type="submit">{mode === "simplifie" ? "Passer en mode complet" : "Passer en mode simplifié"}</button>
      </form>
    </main>
  );
}
