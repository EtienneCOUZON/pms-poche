import Link from "next/link";

export const metadata = { title: "Conditions générales d'utilisation – Mon PMS" };

export default function CGU() {
  return (
    <main className="legal">
      <Link href="/connexion" className="back-link">← Retour</Link>
      <h1>Conditions générales d&apos;utilisation</h1>
      <p className="meta">Version du 9 décembre 2026</p>

      <h2>1. Objet</h2>
      <p>
        « Mon PMS » est un outil en ligne proposé par ECLA Culture SAS, sous la marque ECLA Études (16 rue Cuvier, 69006 Lyon, SIREN 940 059 934).
        Il aide les producteurs qui transforment à la ferme à tenir les enregistrements de leur plan de maîtrise sanitaire (PMS) :
        réceptions, fabrications et lots, températures, nettoyage, ventes, non-conformités, analyses, étiquettes et registre.
      </p>

      <h2>2. Accès et compte</h2>
      <p>
        L&apos;outil est gratuit. Il est réservé aux professionnels (exploitants agricoles, artisans, ateliers de transformation).
        L&apos;utilisateur crée un compte avec une adresse e-mail et un mot de passe, qu&apos;il garde confidentiels. Il est responsable
        des saisies faites depuis son compte.
      </p>

      <h2>3. Responsabilité de l&apos;utilisateur</h2>
      <p>
        L&apos;outil aide à tenir et présenter les enregistrements. Il ne remplace ni le plan de maîtrise sanitaire de l&apos;établissement,
        ni le dossier d&apos;agrément, ni l&apos;avis des services officiels. L&apos;utilisateur reste seul responsable de la sécurité sanitaire
        de ses produits, de l&apos;exactitude de ses saisies, de ses étiquettes et du respect de la réglementation. Les rappels
        réglementaires affichés dans l&apos;outil sont donnés à titre d&apos;information.
      </p>

      <h2>4. Conseils par e-mail (newsletter)</h2>
      <p>
        Lors de l&apos;inscription, l&apos;utilisateur choisit de recevoir ou non les conseils par e-mail d&apos;ECLA Études (newsletter) :
        normes et réglementation sanitaire, contrôles DDPP, astuces PMS, équipements et projets de transformation à la ferme. Il lui
        suffit de laisser cochée ou de décocher la case prévue. Il peut modifier ce choix à tout moment dans sa fiche atelier et se
        désinscrire en un clic depuis chaque e-mail. Ce choix n&apos;a aucun effet sur l&apos;accès à l&apos;outil.
      </p>

      <h2>5. Données</h2>
      <p>
        Les données saisies appartiennent à l&apos;utilisateur. ECLA Études ne les vend ni ne les transmet à des tiers, et ne les
        consulte que pour assurer le support à la demande de l&apos;utilisateur. Le détail figure dans la{" "}
        <Link href="/confidentialite">politique de confidentialité</Link>.
      </p>

      <h2>6. Disponibilité</h2>
      <p>
        ECLA Études s&apos;efforce d&apos;assurer l&apos;accès à l&apos;outil en continu, sans pouvoir le garantir. Une connexion internet est
        nécessaire. L&apos;utilisateur peut à tout moment imprimer ou enregistrer en PDF son registre depuis l&apos;onglet « Registre ».
      </p>

      <h2>7. Fin d&apos;utilisation</h2>
      <p>
        L&apos;utilisateur peut demander la suppression de son compte à contact@ecla-etudes.com. Il est invité à exporter son registre
        avant, les enregistrements du PMS devant être conservés selon les durées réglementaires.
      </p>

      <h2>8. Modifications et droit applicable</h2>
      <p>
        Ces conditions peuvent évoluer ; la version en vigueur est celle publiée sur cette page. Elles sont soumises au droit français.
      </p>
      <p className="meta">Contact : contact@ecla-etudes.com</p>
    </main>
  );
}
