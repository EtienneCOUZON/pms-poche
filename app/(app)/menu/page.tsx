import Link from "next/link";
import { requireUser, isAdmin } from "@/lib/auth";
import { logout } from "@/app/actions/compte";

export default async function Menu() {
  const s = await requireUser();
  const links = [
    { href: "/plan", t: "Mon plan", d: "Hygiène, produits, traçabilité, équipe" },
    { href: "/historique", t: "Registre", d: "Liste et tableaux, suppression avec motif" },
    { href: "/atelier", t: "Fiche atelier", d: "Adresse, statut, compte, conseils par e-mail" },
    { href: "/recettes", t: "Recettes", d: "Ingrédients, allergènes, points à surveiller" },
    { href: "/entree", t: "Entrée", d: "Lait de la ferme, ingrédients, emballages" },
    { href: "/sortie", t: "Sortie", d: "Vente pro, boutique, perte, don" },
    { href: "/receptions", t: "Réceptions (ancienne page)", d: "Historique et fournisseurs" },
    { href: "/ventes", t: "Ventes", d: "Historique et clients" },
    { href: "/releves", t: "Relevés", d: "Enceintes et plan de nettoyage" },
    { href: "/non-conformites", t: "Non-conformités", d: "Registre et DDPP" },
    { href: "/analyses", t: "Analyses", d: "Prélèvement, résultat, plan d'analyses" },
    { href: "/mesures", t: "Mesures de contrôle", d: "Thermomètres, pH-mètre" },
    { href: "/etiquettes", t: "Étiquettes", d: "Impression par lot" },
    { href: "/controle", t: "Registre DDPP", d: "Tout sur une période, en PDF" },
  ];
  if (isAdmin(s.email)) links.push({ href: "/admin", t: "Administration", d: "Comptes et newsletter" });
  return (
    <>
      <h1>Menu</h1>
      <div className="tiles" style={{ marginTop: 12 }}>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="tile">
            <b>{l.t}</b>
            <span>{l.d}</span>
          </Link>
        ))}
      </div>
      <form action={logout}>
        <button className="btn ghost" type="submit" style={{ marginTop: 20 }}>Se déconnecter</button>
      </form>
      <p className="foot-note">
        L&apos;outil aide à tenir vos enregistrements ; vous restez responsable de votre PMS.
        <br />
        <Link href="/cgu">CGU</Link> · <Link href="/confidentialite">Confidentialité</Link> · contact@ecla-etudes.com
      </p>
    </>
  );
}
