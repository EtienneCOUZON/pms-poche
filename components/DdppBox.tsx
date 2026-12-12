/** Aide à la décision « Faut-il prévenir la DDPP ? » (instruction DGAL 2023-14), repliée en accordéon */
export default function DdppBox() {
  return (
    <details className="acc">
      <summary>Faut-il prévenir la DDPP ?</summary>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>Le produit est…</th><th>Dangereux pour la santé</th><th>Non conforme, pas dangereux</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>Encore chez vous (pas vendu)</td>
              <td>À signaler, sauf si les mesures de votre PMS sont appliquées et efficaces</td>
              <td>Pas de signalement</td>
            </tr>
            <tr>
              <td>Déjà vendu ou livré</td>
              <td><b>Alerte : signalement le jour ouvré suivant</b>, et retrait-rappel du lot</td>
              <td>Signalement (4 jours ouvrés au plus)</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="hint">
        Un résultat d&apos;analyse de surface (ex. Listeria) se signale s&apos;il peut rendre vos produits dangereux. Le signalement se fait
        avec le formulaire officiel CERFA 16243 « Déclarer une alerte ou une non-conformité sanitaire » sur{" "}
        <a href="https://mesdemarches.agriculture.gouv.fr" target="_blank" rel="noreferrer">mesdemarches.agriculture.gouv.fr</a>, ou en
        appelant votre DDPP. Il ne remplace pas vos actions correctives. En cas de doute, appelez votre DDPP.
      </p>
    </details>
  );
}
