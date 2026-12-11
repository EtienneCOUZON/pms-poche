import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { FILIERES, STATUTS } from "@/lib/ref";
import { getProfile, visible } from "@/lib/profile";
import { setMode } from "@/app/actions/plan";
import { Flash, type Msg } from "@/components/ui";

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
  const complet = visible(p.mode, "nettoyage");

  const Row = ({ href, t, d, n }: { href: string; t: string; d: string; n?: string | number }) => (
    <li>
      <Link href={href} className="rowlink"><b>{t}</b><div className="meta">{d}</div></Link>
      {n !== undefined && <span className="pill grey">{n}</span>}
    </li>
  );

  return (
    <>
      <section className="panel">
        <span className="pill">{STATUTS[p.statut]?.split(" (")[0] ?? "Statut à compléter"} · {p.mode === "simplifie" ? "mode simplifié" : "mode complet"}</span>
        <h1>Mon plan</h1>
        <p>Ce que vous avez prévu. Les relevés du jour et les rappels en découlent.</p>
      </section>
      <Flash {...m} />

      <Link href="/controle" className="card soft" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
        <b>Préparer un contrôle DDPP</b>
        <div className="meta">Tous vos relevés sur une période, dans l&apos;ordre de la grille d&apos;inspection.</div>
        <span className="btn small" style={{ marginTop: 10 }}>Éditer le registre en PDF</span>
      </Link>

      <section className="card">
        <h2>Hygiène</h2>
        <p className="meta" style={{ marginTop: -4 }}>Ce qui alimente les relevés de tous les jours</p>
        <ul className="list">
          <Row href="/releves#enceintes" t="Enceintes froides" d={`${eq} enceinte${eq > 1 ? "s" : ""} et leurs limites`} n={eq} />
          {complet && <Row href="/plan/nettoyage" t="Plan de nettoyage" d={`${cl} tâche${cl > 1 ? "s" : ""}, produits et fréquences`} n={cl} />}
          {complet && <Row href="/mesures" t="Instruments de mesure" d="Thermomètres, pH-mètre et tolérances" n={ins} />}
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
          <li className="block">
            <b>Affichage</b>
            <div className="meta">
              {p.mode === "simplifie" ? "Mode simplifié : vous ne voyez que ce qui est obligatoire pour vous." : "Mode complet : tout est affiché."}
              {p.filieres.length > 0 && ` · ${p.filieres.map((k) => FILIERES[k]).join(", ")}`}
            </div>
            <form action={setMode} style={{ marginTop: 8 }}>
              <input type="hidden" name="mode" value={p.mode === "simplifie" ? "complet" : "simplifie"} />
              <input type="hidden" name="back" value="/plan" />
              <button className="btn small ghost" type="submit">{p.mode === "simplifie" ? "Passer en mode complet" : "Passer en mode simplifié"}</button>
            </form>
          </li>
        </ul>
      </section>

      <p className="foot-note"><Link href="/menu">Compte, déconnexion et mentions légales</Link></p>
    </>
  );
}
