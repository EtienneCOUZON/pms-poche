import Link from "next/link";
import { logout } from "@/app/actions/compte";
import InstallButton from "@/components/InstallButton";

type L = { href: string; t: string; d: string };

const GROUPS: { h: string; links: L[] }[] = [
  {
    h: "Relevés",
    links: [
      { href: "/releves", t: "Renseigner un relevé", d: "Température, nettoyage, contrôle" },
      { href: "/historique", t: "Registre des relevés", d: "Tableau filtrable par date" },
      { href: "/sans-activite", t: "Sans activité", d: "Congés, fermeture, tarissement" },
      { href: "/mesures", t: "Mesures de contrôle", d: "Thermomètres, pH-mètre" },
      { href: "/analyses", t: "Analyses", d: "Prélèvements, résultats, plan" },
      { href: "/non-conformites", t: "Non-conformités", d: "Registre et DDPP" },
    ],
  },
  {
    h: "Lots et traçabilité",
    links: [
      { href: "/lots", t: "Mes lots", d: "Fabrications, stock, DLC" },
      { href: "/entree", t: "Entrée", d: "Lait, ingrédients, emballages" },
      { href: "/sortie", t: "Sortie", d: "Marché, vente pro, perte, don" },
      { href: "/receptions", t: "Réceptions", d: "Historique et fournisseurs" },
      { href: "/ventes", t: "Ventes", d: "Historique et clients" },
      { href: "/etiquettes", t: "Étiquettes", d: "Impression par lot" },
    ],
  },
  {
    h: "Mon PMS",
    links: [
      { href: "/plan", t: "Mon plan", d: "Hygiène, produits, équipe" },
      { href: "/recettes", t: "Fiches produits", d: "Ingrédients, allergènes, DLC" },
      { href: "/atelier", t: "Fiche atelier", d: "Adresse, statut, compte" },
      { href: "/controle", t: "Registre DDPP", d: "Tout sur une période, en PDF" },
    ],
  },
];

/** Contenu du menu : affiché dans le menu plein écran (bouton ☰) et sur la page /menu */
export default function MenuContent() {
  return (
    <>
      <InstallButton />
      {GROUPS.map((g) => (
        <section key={g.h} className="menu-group">
          <h2>{g.h}</h2>
          <div className="tiles">
            {g.links.map((l) => (
              <Link key={l.href} href={l.href} className="tile">
                <b>{l.t}</b>
                <span>{l.d}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <Link href="/importer" className="btn ghost" style={{ marginTop: 8 }}>Importer des relevés précédents</Link>
      <form action={logout} data-logout="1">
        <button className="btn ghost" type="submit" style={{ marginTop: 8 }}>Se déconnecter</button>
      </form>
      <p className="foot-note">
        L&apos;outil aide à tenir vos enregistrements ; vous restez responsable de votre PMS.
        <br />
        <Link href="/cgu">CGU</Link> · <Link href="/confidentialite">Confidentialité</Link> · contact@ecla-etudes.com
      </p>
    </>
  );
}
