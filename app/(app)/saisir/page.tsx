import Link from "next/link";

const TILES = [
  { href: "/entree", n: "Arrivée", t: "Entrée", d: "Lait, ingrédients, emballages" },
  { href: "/fabrication", n: "Production", t: "Fabrication", d: "Crée le lot et la DLC" },
  { href: "/sortie", n: "Départ", t: "Sortie", d: "Vente pro, boutique, perte, don" },
  { href: "/releves?onglet=temp", n: "Chaque jour", t: "Température", d: "Chambres froides, caves" },
  { href: "/releves?onglet=nettoyage", n: "Chaque jour", t: "Nettoyage", d: "Plan de nettoyage" },
  { href: "/analyses", n: "Laboratoire", t: "Analyse", d: "Prélèvement, résultat" },
  { href: "/mesures", n: "Chaque mois", t: "Mesure de contrôle", d: "Thermomètres, pH-mètre" },
  { href: "/non-conformites/nouvelle", n: "Problème", t: "Non-conformité", d: "Incident, réclamation" },
  { href: "/etiquettes", n: "Impression", t: "Étiquettes", d: "Planche A4 d'un lot" },
];

export default function Saisir() {
  return (
    <>
      <h1>Que voulez-vous noter ?</h1>
      <p className="sub">Date, heure et numéro de lot se remplissent tout seuls.</p>
      <div className="tiles">
        {TILES.map((t) => (
          <Link key={t.href} href={t.href} className="tile">
            <span className="n">{t.n}</span>
            <b>{t.t}</b>
            <span>{t.d}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
