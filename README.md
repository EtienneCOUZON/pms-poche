# Mon PMS – ECLA Études (MVP)

Outil gratuit pour les producteurs qui transforment à la ferme : tenir les enregistrements du PMS au quotidien
sur téléphone, et les montrer à la DDPP le jour d'un contrôle. Design ECLA Études (Instrument Sans, verts #16613f / #0e3d28).

- **Next.js 16** (App Router), hébergé sur **Vercel** (région Francfort, fichier `vercel.json`)
- **Base de données : Turso** (SQLite en ligne, base `pms-poche` à Francfort). En local, un fichier `local.db` est créé tout seul.
- Les tables se créent automatiquement au premier lancement : aucune migration à faire.
- Aucun autre service externe.

## Évolution « maquette v2 »

Le code d'origine est conservé : toutes les anciennes pages (`/releves`, `/receptions`, `/ventes`, `/recettes`, `/controle`…) fonctionnent toujours. La v2 **ajoute** :
démarrage en 3 étapes, navigation à 4 onglets (Mes relevés · Non-conformités · Mes lots · Mon plan), « Mon plan » (nettoyage, équipe, instruments, plan d'analyses), mesures de contrôle, analyse en deux temps, Entrée / Sortie, bilan de lot et inventaire, registre liste + tableaux avec motif de suppression, non-conformités à niveau (1 à 3).
Détail des tables, des règles de calcul et des écrans : voir [ARCHITECTURE-DONNEES.md](ARCHITECTURE-DONNEES.md).

## Ce que fait le MVP

| Écran | Contenu |
|---|---|
| Connexion | Création de compte (CGU, newsletter incluse avec case de refus, e-mail de bienvenue), connexion, mot de passe oublié par e-mail |
| Aujourd'hui | Températures à relever (saisie directe), nettoyages du jour, contrôles visuels « RAS », non-conformités ouvertes, derniers lots |
| Saisir (+) | Raccourcis vers toutes les saisies |
| Fiche atelier | Adresse, filières, statut sanitaire (remise directe, dérogation, agréé + n°), responsable PMS, newsletter, mot de passe |
| Réceptions | Fournisseur, produit, lot, DLC, T°, contrôle visuel ; non conforme → non-conformité automatique |
| Recettes | Ingrédients, 14 allergènes, durée de vie DLC/DDM, poids net, lait cru, **points à surveiller** (pH, pasteurisation, cuisson…) avec limites |
| Fabrication | Recette → valeurs des points à surveiller, matières premières cochées parmi les réceptions ; lot et DLC calculés ; hors limites → non-conformité |
| Lots | Recherche (lot, produit, lot de matière première, client) ; fiche lot avec traçabilité amont/aval, ventes, tableau de retrait-rappel |
| Ventes | Client (avec distance, alerte au-delà de 80 km), bon de livraison imprimable avec n° de lot |
| Relevés | Températures par enceinte, nettoyage selon un plan (jour, semaine, mois) |
| Non-conformités | Registre, assistant « Faut-il prévenir la DDPP ? » (instruction 2023-14), clôture avec action et devenir du produit |
| Analyses | Résultats d'autocontrôles ; non conforme → non-conformité |
| Étiquettes | Planche A4 de 24, mentions obligatoires, allergènes en gras, marque ovale si agréé ; impression bloquée s'il manque une mention |
| Registre | Tout le PMS sur une période, dans l'ordre de la grille d'inspection, imprimable en PDF |
| Administration | Liste des comptes, réinitialisation de mot de passe, export CSV des abonnés newsletter |

Règles communes : date, heure et auteur automatiques ; aucune suppression (une saisie s'annule avec un motif et reste visible, barrée).

## Tester sur ton ordinateur

Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Ouvrir http://localhost:3000. Le compte remi.lagorce@outlook.fr est administrateur permanent (`OWNERS` dans `lib/auth.ts`) ; les autres administrateurs se nomment depuis l'espace Admin. En local, `ADMIN_EMAILS=ton@email.fr npm run dev` donne aussi les droits.

## Mettre en ligne sur Vercel

1. Mettre ce dossier sur GitHub (dépôt privé), puis dans Vercel : *Add New → Project* et choisir le dépôt.
2. Dans *Settings → Environment Variables*, ajouter :

   | Nom | Valeur |
   |---|---|
   | `TURSO_DATABASE_URL` | `libsql://pms-poche-etiennec6938.aws-eu-central-1.turso.io` |
   | `TURSO_AUTH_TOKEN` | le jeton créé dans Turso (bouton *Create Token* de la base) |
   | `AUTH_SECRET` | une longue phrase au hasard (32 caractères minimum), à garder secrète |
   | `ADMIN_EMAILS` | facultatif : e-mails administrateurs permanents en plus de ceux de `lib/auth.ts` (séparés par des virgules) |
   | `SMTP_HOST` | `mail.infomaniak.com` |
   | `SMTP_PORT` | `465` |
   | `SMTP_USER` | `contact@ecla-etudes.com` |
   | `SMTP_PASS` | le mot de passe de la boîte contact@ecla-etudes.com (à saisir toi-même) |
   | `MAIL_FROM` | `ECLA Études <contact@ecla-etudes.com>` |
   | `NOTIFY_EMAIL` | facultatif : adresse prévenue à chaque inscription (par défaut `SMTP_USER`, donc contact@ecla-etudes.com) |
   | `APP_URL` | facultatif : l'adresse finale de l'appli (ex. `https://pms.ecla-etudes.com`), utilisée dans les liens des e-mails |

3. Déployer. Au premier visiteur, les tables sont créées dans Turso.

## E-mails envoyés par l'appli

Depuis contact@ecla-etudes.com (SMTP Infomaniak) : e-mail de bienvenue à l'inscription, alerte « nouvelle inscription » envoyée à contact@ecla-etudes.com, et lien « mot de passe oublié »
(valable 1 heure, utilisable une fois). Sans les variables `SMTP_…`, rien n'est envoyé : l'e-mail est seulement écrit dans
les journaux de Vercel.

## Newsletter

Page Administration → « Exporter les abonnés » : fichier CSV à importer dans Infomaniak Newsletter, qui gère les désinscriptions.
Si quelqu'un se désinscrit dans Infomaniak, il reste à décocher son choix dans l'outil (ou il le fait lui-même dans sa fiche atelier).

## Avant d'ouvrir largement

- Faire relire les CGU et la politique de confidentialité (`app/cgu`, `app/confidentialite`).
- Tester avec 2 ou 3 producteurs (un en lait, un en viande au minimum).

## Organisation du code

```
app/
  actions/        compte.ts (inscription, fiche atelier), saisies.ts (toutes les saisies), plan.ts (démarrage, plan, instruments, prélèvements, stock, v2), admin.ts
  (app)/          pages connectées + barre d'onglets
  connexion/ cgu/ confidentialite/   pages publiques
  etiquette/[id]/ bl/[id]/           pages à imprimer
  admin/newsletter/route.ts          export CSV
lib/
  db.ts           connexion Turso / SQLite et schéma
  auth.ts         session (cookie signé), administrateurs
  ref.ts          allergènes, statuts, filières
  dates.ts form.ts nc.ts today.ts
  profile.ts      profil de l'atelier (v2)
  tasks.ts        « à faire aujourd'hui » calculé depuis le plan (v2)
  stock.ts        stock théorique et bilan de lot (v2)
components/       onglets, formulaires partagés, encadré DDPP
```
