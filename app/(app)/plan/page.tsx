import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one } from "@/lib/db";
import { FILIERES, STATUTS } from "@/lib/ref";
import { getProfile } from "@/lib/profile";
import { Flash, type Msg } from "@/components/ui";
import { toggleStep } from "@/app/actions/plan";

const count = async (sql: string, uid: number) => Number((await one<{ n: number }>(sql, [uid]))?.n ?? 0);

/** Mon plan : tout ce que l'atelier a prévu. Les relevés du jour et les rappels en découlent. */
export default async function Plan({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const p = await getProfile(s.uid);
  const [eq, cl, ins, rec, chk, ana, sup, cli, team] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM equipment WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM cleaning_plan WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM instruments WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM recipes WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM recipe_checks WHERE user_id = ?", s.uid),
    count("SELECT COALESCE(SUM(per_month), 0) AS n FROM analysis_plan WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM suppliers WHERE user_id = ?", s.uid),
    count("SELECT COUNT(*) AS n FROM clients WHERE user_id = ?", s.uid),
    count("SELECT COUNT(*) AS n FROM team_members WHERE user_id = ? AND archived = 0", s.uid),
  ]);

  const steps = await all<{ id: number; label: string; hint: string; status: string }>(
    "SELECT id, label, hint, status FROM setup_steps WHERE user_id = ? ORDER BY id",
    [s.uid],
  );
  const stepsLeft = steps.filter((x) => x.status !== "done").length;

  const Row = ({ href, t, d, n }: { href: string; t: string; d: string; n?: string | number }) => (
    <li>
      <Link href={href} className="rowlink"><b>{t}</b><div className="meta">{d}</div></Link>
      {n !== undefined && <span className="pill grey">{n}</span>}
    </li>
  );

  return (
    <>
      <section className="panel">
        <span className="pill">{STATUTS[p.statut]?.split(" (")[0] ?? "Statut à compléter"}</span>
        <h1>Mon plan</h1>
        <p>Ce que vous avez prévu. Les relevés du jour et les rappels en découlent.</p>
      </section>
      <Flash {...m} />

      <Link href="/controle" className="card soft" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
        <b>Préparer un contrôle DDPP</b>
        <div className="meta">Tous vos relevés sur une période, dans l&apos;ordre de la grille d&apos;inspection.</div>
        <span className="btn small" style={{ marginTop: 10 }}>Éditer le registre en PDF</span>
      </Link>

      <Link href="/historique" className="bigbtn alt">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
        </span>
        <span className="tx"><b>Registre des relevés</b><small>Tout ce qui a été noté, en tableau</small></span>
      </Link>

      {steps.length > 0 && (
        <section className="card">
          <h2>Mise en place de votre PMS</h2>
          <p className="meta" style={{ marginTop: -4 }}>
            {stepsLeft === 0 ? "Toutes les étapes sont faites." : `${stepsLeft} étape${stepsLeft > 1 ? "s" : ""} à réaliser, sur ${steps.length}.`}
          </p>
          <ul className="list">
            {steps.map((x) => (
              <li key={x.id} style={x.status === "done" ? { opacity: 0.6 } : undefined}>
                <span><b style={x.status === "done" ? { textDecoration: "line-through" } : undefined}>{x.label}</b>{x.hint && <div className="meta">{x.hint}</div>}</span>
                <form action={toggleStep}>
                  <input type="hidden" name="id" value={x.id} />
                  <input type="hidden" name="back" value="/plan" />
                  <button className="linkbtn" type="submit">{x.status === "done" ? "Rouvrir" : "Fait"}</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Hygiène</h2>
        <p className="meta" style={{ marginTop: -4 }}>Ce qui alimente les relevés de tous les jours</p>
        <ul className="list">
          <Row href="/releves#enceintes" t="Enceintes froides" d={`${eq} enceinte${eq > 1 ? "s" : ""} et leurs limites`} n={eq} />
          <Row href="/plan/nettoyage" t="Plan de nettoyage" d={`${cl} tâche${cl > 1 ? "s" : ""}, produits et fréquences`} n={cl} />
          <Row href="/mesures" t="Instruments de mesure" d="Thermomètres, pH-mètre et tolérances" n={ins} />
        </ul>
      </section>

      <section className="card">
        <h2>Produits et points critiques</h2>
        <p className="meta" style={{ marginTop: -4 }}>Les fiches qui servent à chaque fabrication</p>
        <ul className="list">
          <Row href="/recettes" t="Fiches produits" d="Ingrédients, allergènes, DLC, poids" n={rec} />
          <Row href="/recettes" t="Points critiques" d="pH, caillage, pasteurisation, et leurs limites" n={chk} />
          <Row href="/analyses#plan" t="Plan d'analyses" d="Quoi, quand, quel laboratoire" n={`${ana} / mois`} />
        </ul>
      </section>

      <section className="card">
        <h2>Traçabilité</h2>
        <p className="meta" style={{ marginTop: -4 }}>Qui vous livre, à qui vous livrez</p>
        <ul className="list">
          <Row href="/entree" t="Fournisseurs" d="Avec leur statut sanitaire" n={sup} />
          <Row href="/ventes" t="Clients professionnels" d="Avec la distance (80 km en dérogation)" n={cli} />
        </ul>
      </section>

      <section className="card">
        <h2>Atelier</h2>
        <p className="meta" style={{ marginTop: -4 }}>Qui vous êtes</p>
        <ul className="list">
          <Row href="/atelier" t="Fiche atelier et statut" d="Adresse, statut sanitaire, responsable du PMS" />
          <Row href="/plan/equipe" t="Équipe" d="Les personnes qui saisissent" n={team} />
          {p.filieres.length > 0 && (
            <li className="block">
              <b>Filières</b>
              <div className="meta">{p.filieres.map((k) => FILIERES[k]).join(", ")}</div>
            </li>
          )}
        </ul>
      </section>

      <p className="foot-note"><Link href="/menu">Compte, déconnexion et mentions légales</Link></p>
    </>
  );
}
