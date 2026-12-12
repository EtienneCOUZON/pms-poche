/**
 * Types de recette : valeurs proposées à la création d'une fiche produit.
 * Durées de vie : durées usuelles de la filière lait (instruction DGAL 2024-270), repères du guide fermier porc
 * (Chambres d'agriculture, 2022), arrêté du 21 décembre 2009 (plats cuisinés), autres : estimations.
 * Fréquences d'analyse : repères courants pour un petit atelier, non réglementaires (sauf lait cru et viande hachée).
 * Ce sont des estimations : la durée de vie doit être vérifiée, contrôlée et déterminée par un laboratoire.
 */

export type DefCheck = { name: string; unit: string; min?: number; max?: number };
export type DefAnalysis = { kind: "produit" | "dlc"; label: string; every: number; germs: string };
export type RecipeType = {
  key: string;
  label: string;
  group: string;
  hint: string;
  dlc_type: "DLC" | "DDM";
  dlc_days: number;
  storage: string;
  raw_milk?: boolean;
  /** D'où vient la durée proposée */
  ref: string;
  checks: DefCheck[];
  analyses: DefAnalysis[];
  steps: string[];
};

const L = "Listeria monocytogenes";
const dlcCheck = (every = 6): DefAnalysis => ({ kind: "dlc", label: "Vérification de la DLC (J0 / J final)", every, germs: L });
const PAST: DefCheck[] = [
  { name: "Température de pasteurisation", unit: "°C", min: 72 },
  { name: "Durée de pasteurisation", unit: "s", min: 15 },
];
const LAIT_REF = "Durée usuelle de la filière lait (instruction 2024-270), pour un atelier en flexibilité.";

export const RECIPE_TYPES: RecipeType[] = [
  {
    key: "yaourt", label: "Yaourts et laits fermentés", group: "Lait et produits laitiers", hint: "Yaourt, lait ribot, gwell",
    dlc_type: "DLC", dlc_days: 28, storage: "À conserver entre 0 et +8 °C", ref: `${LAIT_REF} +8 °C maximum.`,
    checks: [
      { name: "Température de pasteurisation", unit: "°C", min: 85 },
      { name: "pH en fin d'étuvage", unit: "pH", max: 4.6 },
      { name: "Température après refroidissement", unit: "°C", max: 8 },
    ],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, entérobactéries` }, dlcCheck()],
    steps: ["Réception du lait", "Pasteurisation", "Refroidissement à 43 °C", "Ensemencement", "Mise en pots", "Étuvage", "Refroidissement", "Stockage et vente"],
  },
  {
    key: "frais_past", label: "Fromages frais, faisselles (lait pasteurisé)", group: "Lait et produits laitiers", hint: "Faisselle, fromage blanc",
    dlc_type: "DLC", dlc_days: 28, storage: "À conserver entre 0 et +8 °C", ref: `${LAIT_REF} +8 °C maximum.`,
    checks: [...PAST, { name: "pH au moulage", unit: "pH", max: 4.6 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, E. coli, staphylocoques` }, dlcCheck()],
    steps: ["Réception du lait", "Pasteurisation", "Refroidissement", "Ensemencement et emprésurage", "Caillage", "Moulage et égouttage", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "frais_cru", label: "Fromages frais, faisselles (lait cru)", group: "Lait et produits laitiers", hint: "Lactique, faisselle au lait cru",
    dlc_type: "DLC", dlc_days: 15, storage: "À conserver entre 0 et +8 °C", raw_milk: true, ref: `${LAIT_REF} +8 °C maximum.`,
    checks: [{ name: "Température du lait à la mise en œuvre", unit: "°C", max: 8 }, { name: "pH au moulage", unit: "pH", max: 4.6 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 1, germs: `${L}, salmonelles, staphylocoques, E. coli` }, dlcCheck(3)],
    steps: ["Réception du lait", "Ensemencement et emprésurage", "Caillage", "Moulage et égouttage", "Salage", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "affine_cru", label: "Fromages affinés au lait cru", group: "Lait et produits laitiers", hint: "Tomme, pâte pressée, croûte fleurie",
    dlc_type: "DDM", dlc_days: 60, storage: "À conserver entre +4 et +8 °C", raw_milk: true,
    ref: "DDM possible pour un fromage affiné : à justifier (pH, aw, durée d'affinage). Vendu râpé ou tranché, il repasse en DLC.",
    checks: [{ name: "pH au démoulage", unit: "pH" }, { name: "Température de la cave d'affinage", unit: "°C", max: 14 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 1, germs: `${L}, salmonelles, staphylocoques, E. coli` }],
    steps: ["Réception du lait", "Emprésurage", "Caillage", "Décaillage et moulage", "Pressage", "Démoulage et salage", "Affinage", "Stockage et vente"],
  },
  {
    key: "affine_past", label: "Fromages affinés au lait pasteurisé", group: "Lait et produits laitiers", hint: "Tomme, raclette",
    dlc_type: "DDM", dlc_days: 60, storage: "À conserver entre +4 et +8 °C",
    ref: "DDM possible pour un fromage affiné : à justifier (pH, aw, durée d'affinage). Vendu râpé ou tranché, il repasse en DLC.",
    checks: [...PAST, { name: "pH au démoulage", unit: "pH" }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, E. coli, staphylocoques` }],
    steps: ["Réception du lait", "Pasteurisation", "Emprésurage", "Caillage", "Moulage et pressage", "Démoulage et salage", "Affinage", "Stockage et vente"],
  },
  {
    key: "lait_past", label: "Lait pasteurisé", group: "Lait et produits laitiers", hint: "Lait entier en bouteille",
    dlc_type: "DLC", dlc_days: 10, storage: "À conserver entre 0 et +4 °C", ref: `${LAIT_REF} +4 °C maximum.`,
    checks: [...PAST, { name: "Température après refroidissement", unit: "°C", max: 4 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, entérobactéries` }, dlcCheck()],
    steps: ["Réception du lait", "Pasteurisation", "Refroidissement", "Mise en bouteilles", "Stockage et vente"],
  },
  {
    key: "creme", label: "Crème", group: "Lait et produits laitiers", hint: "Crème crue ou pasteurisée",
    dlc_type: "DLC", dlc_days: 21, storage: "À conserver entre 0 et +4 °C",
    ref: `${LAIT_REF} Crème pasteurisée 21 jours ; crème crue 15 jours avec ferment, 7 jours sans.`,
    checks: [{ name: "Température de la crème au conditionnement", unit: "°C", max: 4 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, E. coli, salmonelles` }, dlcCheck()],
    steps: ["Réception du lait", "Écrémage", "Maturation", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "beurre", label: "Beurre", group: "Lait et produits laitiers", hint: "Beurre cru ou pasteurisé",
    dlc_type: "DLC", dlc_days: 15, storage: "À conserver entre 0 et +4 °C",
    ref: `${LAIT_REF} Beurre cru : 22 jours si pH < 4,7, 15 jours sinon.`,
    checks: [{ name: "pH de la crème maturée", unit: "pH", max: 4.7 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, E. coli, salmonelles` }, dlcCheck()],
    steps: ["Réception de la crème", "Maturation", "Barattage", "Lavage et malaxage", "Moulage et conditionnement", "Stockage et vente"],
  },
  {
    key: "dessert", label: "Desserts lactés", group: "Lait et produits laitiers", hint: "Crème dessert, riz au lait",
    dlc_type: "DLC", dlc_days: 21, storage: "À conserver entre 0 et +4 °C", ref: `${LAIT_REF} Pot scellé : 21 jours ; non scellé : 7 jours.`,
    checks: [{ name: "Température de cuisson", unit: "°C", min: 85 }, { name: "Température après 2 h de refroidissement", unit: "°C", max: 10 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, entérobactéries, Bacillus cereus` }, dlcCheck()],
    steps: ["Réception du lait et des ingrédients", "Cuisson", "Mise en pots", "Refroidissement rapide", "Stockage et vente"],
  },
  {
    key: "viande", label: "Viande fraîche découpée", group: "Viande et charcuterie", hint: "Colis de bœuf, porc, agneau",
    dlc_type: "DLC", dlc_days: 3, storage: "À conserver entre 0 et +4 °C",
    ref: "Pas de durée de référence : la durée dépend surtout de l'emballage (vrac, sous vide). Test de vieillissement nécessaire.",
    checks: [{ name: "Température de la viande à la découpe", unit: "°C", max: 4 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 6, germs: "E. coli, salmonelles" }, dlcCheck()],
    steps: ["Réception des carcasses", "Stockage en chambre froide", "Découpe", "Conditionnement (vrac ou sous vide)", "Stockage et vente"],
  },
  {
    key: "hachee", label: "Viande hachée, saucisses fraîches", group: "Viande et charcuterie", hint: "Steak haché, merguez, chair à saucisse",
    dlc_type: "DLC", dlc_days: 3, storage: "À conserver entre 0 et +2 °C",
    ref: "Guide fermier porc : saucisse fraîche 3 à 4 jours en vrac. Viande hachée : pas de durée de référence, test de vieillissement.",
    checks: [{ name: "Température de la viande au hachage", unit: "°C", max: 2 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: "Salmonelles, E. coli, flore aérobie" }, dlcCheck()],
    steps: ["Réception de la viande", "Parage", "Hachage au froid", "Assaisonnement et embossage", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "charcuterie", label: "Charcuterie cuite", group: "Viande et charcuterie", hint: "Jambon cuit, pâté, rillettes",
    dlc_type: "DLC", dlc_days: 6, storage: "À conserver entre 0 et +4 °C",
    ref: "Guide fermier porc : jambon cuit et pâté de campagne 6 jours en vrac, rillettes 12 jours en pot.",
    checks: [{ name: "Température à cœur en fin de cuisson", unit: "°C", min: 70 }, { name: "Température après 2 h de refroidissement", unit: "°C", max: 10 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, entérobactéries` }, dlcCheck()],
    steps: ["Réception de la viande", "Préparation", "Cuisson", "Refroidissement rapide", "Tranchage ou mise en pots", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "plat", label: "Plats cuisinés", group: "Viande et charcuterie", hint: "Plats traiteur réfrigérés",
    dlc_type: "DLC", dlc_days: 3, storage: "À conserver entre 0 et +3 °C",
    ref: "Arrêté du 21 décembre 2009 : sans étude, 3 jours au maximum après la fabrication, entre 0 et +3 °C.",
    checks: [{ name: "Température à cœur en fin de cuisson", unit: "°C", min: 63 }, { name: "Température après 2 h de refroidissement", unit: "°C", max: 10 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: `${L}, entérobactéries, Bacillus cereus` }, dlcCheck()],
    steps: ["Réception des ingrédients", "Préparation", "Cuisson", "Refroidissement rapide", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "salaison", label: "Salaisons sèches", group: "Viande et charcuterie", hint: "Saucisson, jambon sec",
    dlc_type: "DDM", dlc_days: 90, storage: "À conserver dans un endroit frais et sec",
    ref: "DDM possible si le produit est assez sec ou acide (aw et pH mesurés). Tranché : DLC à valider.",
    checks: [{ name: "Perte de poids en fin de séchage", unit: "%" }, { name: "Activité de l'eau (aw) en fin de séchage", unit: "aw", max: 0.92 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 6, germs: `Salmonelles, ${L}, staphylocoques` }],
    steps: ["Réception de la viande", "Hachage et salage", "Embossage", "Étuvage", "Séchage", "Conditionnement", "Stockage et vente"],
  },
  {
    key: "conserve", label: "Conserves stérilisées", group: "Végétal et conserves", hint: "Bocaux, terrines appertisées",
    dlc_type: "DDM", dlc_days: 730, storage: "À conserver à température ambiante",
    ref: "DDM justifiée par le barème de stérilisation, validé par produit et par format.",
    checks: [{ name: "Valeur stérilisatrice F0", unit: "min", min: 3 }],
    analyses: [{ kind: "produit", label: "Test de stabilité (étuvage)", every: 12, germs: "" }],
    steps: ["Réception des ingrédients", "Préparation", "Remplissage des bocaux", "Fermeture", "Stérilisation", "Refroidissement", "Étiquetage et stockage"],
  },
  {
    key: "confiture", label: "Confitures, gelées", group: "Végétal et conserves", hint: "Confitures, compotes sucrées",
    dlc_type: "DDM", dlc_days: 365, storage: "À conserver à température ambiante, au frais après ouverture",
    ref: "DDM justifiée par le sucre, l'acidité et la fermeture à chaud.",
    checks: [{ name: "Taux de sucre", unit: "°Brix", min: 60 }],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 12, germs: "Levures, moisissures" }],
    steps: ["Réception des fruits", "Tri et préparation", "Cuisson", "Remplissage à chaud", "Fermeture", "Refroidissement", "Étiquetage et stockage"],
  },
  {
    key: "oeufs", label: "Œufs coquille", group: "Autres", hint: "Œufs de votre élevage",
    dlc_type: "DDM", dlc_days: 28, storage: "À conserver au frais, sans variation de température",
    ref: "Réglementation : 28 jours après la ponte au maximum, vente au consommateur avant le 21e jour.",
    checks: [],
    analyses: [],
    steps: ["Ramassage", "Tri et mirage", "Calibrage", "Emballage et marquage", "Stockage et vente"],
  },
  {
    key: "autre", label: "Autre produit", group: "Autres", hint: "Produit sans catégorie ci-dessus",
    dlc_type: "DLC", dlc_days: 7, storage: "À conserver entre 0 et +4 °C",
    ref: "Pas de durée de référence : test de vieillissement nécessaire.",
    checks: [],
    analyses: [{ kind: "produit", label: "Analyse produit fini", every: 3, germs: L }, dlcCheck()],
    steps: ["Réception des ingrédients", "Fabrication", "Conditionnement", "Stockage et vente"],
  },
];

export const typeOf = (key?: string | null) => RECIPE_TYPES.find((t) => t.key === key) ?? null;

/** Avertissement affiché à côté de chaque durée de vie proposée */
export const DLC_WARNING = "Estimation : la durée de vie doit être vérifiée, contrôlée et déterminée par un laboratoire.";
