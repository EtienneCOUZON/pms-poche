import Link from "next/link";

export const metadata = { title: "Politique de confidentialité – Mon PMS (Ecla Études)" };

export default function Confidentialite() {
  return (
    <main className="legal">
      <Link href="/connexion" className="back-link">← Retour</Link>
      <h1>Politique de confidentialité</h1>
      <p className="meta">Version du 9 décembre 2026</p>

      <h2>Responsable du traitement</h2>
      <p>ECLA Culture SAS (marque ECLA Études), 16 rue Cuvier, 69006 Lyon. Contact : contact@ecla-etudes.com.</p>

      <h2>Données collectées</h2>
      <ul>
        <li>Compte : nom de la ferme, e-mail, téléphone, mot de passe (enregistré chiffré, illisible pour nous).</li>
        <li>Fiche atelier : adresse, filières, statut sanitaire, numéro d&apos;agrément, responsable du PMS.</li>
        <li>Enregistrements du PMS saisis par l&apos;utilisateur, dont les noms et adresses de ses fournisseurs et clients professionnels.</li>
        <li>Choix concernant la newsletter, avec sa date.</li>
      </ul>

      <h2>Pourquoi</h2>
      <ul>
        <li>Fournir l&apos;outil (exécution des conditions générales d&apos;utilisation).</li>
        <li>Vous contacter par e-mail ou par téléphone au sujet de l&apos;outil et des services d&apos;ECLA Études (intérêt légitime, avec droit d&apos;opposition à tout moment, sur simple demande à contact@ecla-etudes.com).</li>
        <li>Envoyer la newsletter d&apos;ECLA Études aux professionnels inscrits, sur des sujets liés à leur métier (intérêt légitime, avec droit d&apos;opposition à tout moment).</li>
      </ul>

      <h2>Hébergement</h2>
      <p>
        L&apos;application est hébergée par Vercel, sur des serveurs situés à Francfort (Allemagne). La base de données est hébergée par
        Turso, également à Francfort. Aucun cookie publicitaire ni de mesure d&apos;audience : un seul cookie technique sert à rester
        connecté.
      </p>

      <h2>Durée de conservation</h2>
      <p>
        Les données sont conservées tant que le compte existe. Après une demande de suppression, elles sont effacées sous 30 jours.
        L&apos;e-mail des personnes désinscrites de la newsletter est conservé dans une liste d&apos;opposition pour ne plus les solliciter.
      </p>

      <h2>Vos droits</h2>
      <p>
        Accès, rectification, effacement, portabilité, opposition : écrivez à contact@ecla-etudes.com. Vous pouvez aussi saisir la
        CNIL (cnil.fr).
      </p>
      <p>
        <Link href="/cgu">Conditions générales d&apos;utilisation</Link>
      </p>
    </main>
  );
}
