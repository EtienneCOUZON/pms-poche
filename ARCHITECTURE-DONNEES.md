# Architecture des données · Mon PMS (maquette v2)

Base SQLite (Turso en ligne, `local.db` en local). Schéma dans `lib/db.ts`. Toutes les tables portent `user_id` : **un compte = un atelier**, aucune donnée partagée entre ateliers.

**Règles communes** (inchangées)
- Date, heure et auteur automatiques : `created_at` (heure de Paris, texte `AAAA-MM-JJ HH:MM`), `author`.
- **Jamais de suppression** : une saisie s'annule avec un motif (`cancelled_at`, `cancel_reason`, et en v2 `cancelled_by`). Elle reste visible, barrée, et sort des calculs.
- Les tables ajoutées en v2 sont créées par `CREATE TABLE IF NOT EXISTS`, les colonnes ajoutées par `ALTER TABLE … ADD COLUMN` (erreur « déjà présente » ignorée) : **aucune migration à lancer, aucun compte existant cassé**. Les comptes existants gardent `onboarded = 1` : ils ne voient pas le démarrage.

## Vue d'ensemble

```mermaid
erDiagram
  users ||--o{ team_members : "équipe"
  users ||--o{ equipment : "enceintes"
  users ||--o{ cleaning_plan : "plan nettoyage"
  users ||--o{ instruments : "instruments"
  users ||--o{ analysis_plan : "plan analyses"
  users ||--o{ recipes : "fiches produits"
  users ||--o{ suppliers : ""
  users ||--o{ clients : ""
  equipment ||--o{ readings : "relevés T°"
  equipment ||--o| instruments : "thermomètre de"
  cleaning_plan ||--o{ cleanings : "fait"
  instruments ||--o{ instrument_checks : "contrôles"
  analysis_plan ||--o{ analysis_points : "prélèvements définis"
  analysis_plan ||--o{ samples : "séries de prélèvements"
  samples ||--o{ sample_points : "prélèvements validés"
  samples ||--o{ analyses : "résultats par germe"
  recipes ||--o{ recipe_checks : "points critiques"
  recipes ||--o| recipe_diagrams : "diagramme (facultatif)"
  recipe_diagrams ||--o{ diagram_steps : "étapes"
  recipes ||--o{ analysis_plan : "analyses produit et DLC"
  recipe_checks ||--o{ batch_checks : "enregistrements"
  batches ||--o{ batch_checks : "enregistrements"
  batches ||--o{ sample_points : "lot prélevé"
  recipes ||--o{ batches : "lots"
  suppliers ||--o{ receptions : "entrées"
  receptions ||--o{ batch_inputs : "entre dans"
  batches ||--o{ batch_inputs : ""
  batches ||--o{ batch_checks : "valeurs relevées"
  batches ||--o{ sales : "ventes pro"
  clients ||--o{ sales : ""
  batches ||--o{ stock_moves : "casse, don, inventaire…"
  batches ||--o{ samples : "prélevé sur"
  nonconformities }o--o{ batches : "batch_codes"
```

## Tables

### Compte et profil · `users` (existante, colonnes ajoutées)
| Colonne | Rôle |
|---|---|
| `email`, `password_hash`, `farm_name`, `phone`, `address`, `filieres`, `statut`, `agrement`, `responsable`, `newsletter*` | inchangées |
| **`onboarded`** | 0 = doit passer le démarrage (nouveaux comptes), 1 = fait (comptes existants) |
| `mode` | **plus utilisée** (ancien mode simplifié / complet, supprimé) : tout est affiché pour tout le monde, la colonne reste pour ne rien détruire |
| **`sells_to`** | `particuliers` · `proches` · `gros` (écran Démarrage 2) |
| **`team_size`** | `petite` (1-2) · `moyenne` (3-5) · `grande` (6+) |
| **`volume`** | `petit` · `moyen` · `grand` (lait par semaine) |
| **`description`** | Description courte de l'atelier (Fiche atelier, carte « Mon atelier ») |
| **`is_admin`** | 1 = administrateur nommé depuis l'espace Admin (les administrateurs permanents sont dans `lib/auth.ts`) |
| **`flex`**, **`limits_ok`** | Flexibilité retenue au démarrage ; limites de la dérogation respectées (1/0) |

Le **profil** (« Petit atelier fromager en remise directe ») n'est pas stocké : il se calcule (`lib/profile.ts`) à partir de `filieres`, `statut`, `team_size`. Statut proposé : `particuliers` → remise directe, `proches` → dérogation, `gros` → agréé.

### Plan (ce qui est prévu) : alimente « Mes relevés »
| Table | Contenu | Ajouts v2 |
|---|---|---|
| `equipment` | Enceintes, `min_temp`, `max_temp` | **`description`** |
| `cleaning_plan` | Tâches (`method` = description libre) : `zone`, `frequency` (`jour`/`semaine`/`mois`/`utilisation`/**`fabrication`**), `product` | **`method`**, **`assignee`** |
| **`instruments`** | Thermomètres, pH-mètre : `kind`, `tolerance`, `frequency`, `equipment_id` (thermomètre d'une enceinte), `status` (`ok`/`a_regler`), **`description`** | nouvelle |
| **`analysis_plan`** | « Analyse mensuelle » : `label`, `target_kind`, `germs`, `per_month`, `lab`, **`every_months`** (1 = chaque mois, 3 = trimestriel…), **`description`** | nouvelle |
| **`analysis_points`** | Prélèvements d'une analyse du plan (ex. siphon, plan de travail) : `plan_id`, `label`, `description`, `archived`. Sans prélèvement défini, l'analyse en compte un seul, à son nom | nouvelle |
| **`sample_points`** | Prélèvement validé dans une série : `sample_id`, `point_id`, `label`, `done` (fait ou non), `comment`, `author`, `batch_id` (lot prélevé, analyse produit ou DLC). La série (`samples`) est « prelevement » tant qu'il en reste, puis « attente » (résultat attendu), puis « rendu » (+ `samples.notes`) | nouvelle |
| **`controls`** | Plans de maintenance, de gestion des nuisibles et autres contrôles : `kind` (`maintenance`/`nuisibles`/`autre`), `label`, `frequency` (`jour`…`an`, `date` = une seule fois), `next_on` (date de passage, avancée à chaque relevé), `notes` (prestataire) | nouvelle |
| **`setup_steps`** | Démarches avant de vendre (déclarations, cerfa, dossier d'agrément), selon le statut (`demarchesFor`, `lib/onboarding.ts`), cochées dans « Mon plan » : `step_key` (`d_…`), `label`, `hint`, `status` (`todo`/`done`). Les anciennes étapes restent en base, non affichées | nouvelle |
| **`team_members`** | Prénom + rôle : alimente la liste « Fait par » | nouvelle |
| `recipes` | Fiche produit : `category` (type de recette, `lib/recipe-types.ts` : durée de vie estimée, points critiques, analyses et étapes proposés), ingrédients, 14 allergènes (`allergens`), DLC/DDM, poids, `raw_milk` | + `category` |
| `recipe_checks` | Points critiques d'un produit (mini, maxi, unité, `action` si hors limites, `created_at`), même sans diagramme. Gardent leur id d'une modification à l'autre | + `action`, `created_at` |
| **`recipe_diagrams`** | Diagramme de fabrication d'une recette (0 ou 1) | nouvelle |
| **`diagram_steps`** | Étapes du diagramme dans l'ordre : `position`, `label`, `detail` (paramètres), `critical` (point critique) | nouvelle |
| `batch_checks` | Enregistrement d'un point critique sur un lot : `check_id`, valeur, `conform`, `action`, `author`, `created_at`. Un lot récent (30 jours) dont un point manque est « en cours » (`lib/points.ts`) | + `check_id`, `action`, `author`, `created_at` |
| `analysis_plan` | Analyse du plan : `target_kind` produit, surface ou `dlc` (vérification de la DLC), fréquence, `recipe_id` (produit concerné, facultatif) | + `recipe_id` |
| `suppliers` | Fournisseurs + statut sanitaire | **`kind`** (`interne` = « Lait de la ferme ») |
| `clients` | Clients pros + `distance_km` (alerte > 80 km) | · |

### Relevés (ce qui est fait) : tous « annulables »
| Table | Contenu | Ajouts v2 |
|---|---|---|
| `readings` | Température : `equipment_id`, `value`, `conform`, `action` | `cancelled_by` ; actions rapides concaténées dans `action` |
| `cleanings` | Nettoyage fait (`plan_id` ou hors plan), **`conform`** (non conforme = NC) | `cancelled_by` |
| **`control_records`** | Relevé d'un contrôle prévu (`control_id`) ou ponctuel (« Ajouter un relevé ») : `kind`, `label`, `value`, `conform`, `notes`, `proof` (preuve de passage) ; non conforme = NC | nouvelle |
| `daily_checks` | Contrôle visuel du jour (RAS / anomalie) | `cancelled_by` |
| **`instrument_checks`** | Mesure de contrôle : `reference`, `reading`, `gap`, `ok` (écart ≤ `instruments.tolerance`) | nouvelle |
| **`samples`** | Prélèvement : `plan_id`, `batch_id`, `target`, `germs`, `lab`, `sent_on`, `status` (`attente` → `rendu`) | nouvelle (étape 1 de l'analyse) |
| `analyses` | **Un résultat par germe** : `germ`, `conform`, `report_ref` | **`sample_id`** (étape 2 de l'analyse), `cancelled_by` |

### Lots et traçabilité
| Table | Contenu | Ajouts v2 |
|---|---|---|
| `receptions` | **Entrée** : produit, lot fournisseur, DLC, T°, contrôle, décision | **`kind`** : `lait_ferme` · `matiere` (ingrédient) · `emballage` |
| `batches` | **Lot fabriqué** : code `PA-AAMMJJ-NN`, DLC calculée | **`qty_made`**, **`milk_l`** (rendement), **`blocked`**, **`sold_out`** (épuisé, à la main) |
| `batch_inputs` | Quelles entrées sont dans quel lot (amont) | · |
| `batch_checks` | Valeurs des points critiques relevées à la fabrication | · |
| `sales` | **Vente pro** d'un lot à un client (aval, bon de livraison) | **`qty_num`** (quantité chiffrée), `bl_no` |
| **`stock_moves`** | Sorties hors vente pro : `kind` = `casse` · `declasse` · `boutique` · `salarie` · `don` · `perte` · `analyse` · `inventaire`, `quantity` | nouvelle |

**Stock théorique d'un lot** = `batches.qty_made` − Σ `stock_moves` (hors inventaire) − Σ `sales.qty_num`.
**Écart d'inventaire** = dernier `stock_moves(kind='inventaire').quantity` − stock théorique. (`lib/stock.ts`)
**Part vendue aux pros** (plafond 30 % en dérogation) = Σ `sales.qty_num` du mois ÷ Σ `batches.qty_made` du mois.

### Non-conformités · `nonconformities`
Existante (`source`, `description`, `batch_codes`, `action`, `product_fate`, `ddpp`, `closed_at`) + v2 :
**`category`** (Froid, Nettoyage, Nuisibles… 12 familles), **`level`** (1 à 3), **`products_where`** (`chez_moi`/`vendus`), **`danger`** (`non`/`oui`/`doute`), **`prevention`**.
**`nonconformity_batches`** (`nc_id`, `batch_id`) : lots existants rattachés à une NC (le texte `batch_codes` reste rempli pour l'impression).
Le **niveau** se calcule (`lib/nc.ts`, instruction DGAL 2023-14) : danger + vendus → **3** (alerte J+1) · danger + chez moi, ou vendus sans danger → **2** (signalement) · sinon **1** (écart rattrapé). Les NC automatiques (température, fabrication, réception, analyse, instrument) portent leur `category` et `source`.

### Technique
- `password_resets` (inchangée).
- **`offline_receipts`** (`client_id`, `user_id`, `created_at`) : identifiants des relevés notés hors ligne déjà reçus, pour qu'un renvoi ne crée jamais de doublon (`/api/hors-ligne`).

### Hors ligne
Les températures, nettoyages et contrôles visuels se notent sans réseau : le téléphone les garde (`localStorage`, avec l'heure de la saisie) et les envoie à `/api/hors-ligne` au retour de la connexion (`components/OfflineSync.tsx`, logique commune `lib/releves.ts`). Un relevé hors limites noté hors ligne sans action corrective est enregistré avec « action corrective à préciser » et ouvre la non-conformité. Le service worker (`public/sw.js`) garde les pages déjà ouvertes ; elles sont effacées à la déconnexion.

## D'où vient chaque écran de la maquette

| Écran maquette | Route | Tables lues / écrites |
|---|---|---|
| Démarrage 1-2-3 | `/demarrage` | `users` (+ modèles : `equipment`, `cleaning_plan`, `instruments`, `analysis_plan`) |
| Relevés du jour à faire (« À faire aujourd'hui », « En attente ») | `/` | plan du jour (`lib/tasks.ts`, `lib/controles.ts`) |
| Renseigner un relevé (onglets : températures, nettoyage, maintenance, nuisibles, analyse et contrôle, autre) | `/releves?onglet=…` | `equipment`, `readings`, `cleanings`, `daily_checks`, `controls`, `control_records`, NC auto |
| Plan de suivi | `/plan/temperatures`, `/plan/maintenance`, `/plan/nettoyage`, `/plan/nuisibles`, `/plan/analyses`, `/plan/autres` | `equipment`, `controls`, `cleaning_plan`, `analysis_plan`, `instruments` |
| Signaler une non-conformité (avec « Faut-il prévenir la DDPP ? ») | `/non-conformites/nouvelle` | `nonconformities` |
| Mesure de contrôle | `/mesures` | `instruments`, `instrument_checks`, NC auto |
| Analyse (2 temps) | `/analyses` | `analysis_plan`, `samples`, `analyses`, NC auto |
| Registre des relevés (tableau filtrable par date) | `/historique`, détail et annulation `/historique/saisie` | `readings`, `cleanings`, `daily_checks`, `instrument_checks`, `analyses`, `control_records` (`lib/registre.ts`) ; motif de suppression |
| Registre DDPP (PDF) | `/controle` | inchangé |
| Mes lots | `/lots` | `batches` + stock calculé |
| Entrée / Fabrication / Sortie | `/entree`, `/fabrication`, `/sortie` | `receptions`, `batches`, `sales`, `stock_moves` |
| Fiche lot (bilan) | `/lots/[id]` | `batches`, `stock_moves`, `sales`, `batch_inputs`, `batch_checks` |
| Étiquettes / Planche A4 | `/etiquettes`, `/etiquette/[id]` | inchangé |
| Mon plan (Mon atelier, Plan de suivi, Fiche produit, volets hygiène / HACCP / traçabilité), Équipe | `/plan`, `/plan/equipe` | comptages + `team_members` |
| Fiches produits : liste, création (`/recettes/nouvelle` : type de recette puis fiche préremplie, `?premiere=1` après le démarrage → retour sur « Mes relevés »), modification (`/recettes/[id]`) : fiche, diagramme, points critiques et analyses, enregistrés ensemble | `/recettes` | `recipes`, `recipe_diagrams`, `diagram_steps`, `recipe_checks`, `analysis_plan` |
| Enregistrements des points critiques d'un produit, lot par lot ; encadré « en cours » en bas de Mes lots | `/recettes/[id]/points`, `/lots` | `batch_checks` |
| Non-conformités / Signaler | `/non-conformites` | `nonconformities` |
