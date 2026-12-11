// Référentiels : allergènes, statuts, filières, fréquences

/** Les 14 allergènes du règlement INCO 1169/2011 (annexe II), avec les mots à mettre en gras. */
export const ALLERGENS: { key: string; label: string; words: string[] }[] = [
  { key: "gluten", label: "Gluten", words: ["gluten", "blé", "seigle", "orge", "avoine", "épeautre", "kamut", "farine"] },
  { key: "crustaces", label: "Crustacés", words: ["crustacé", "crevette", "crabe", "homard", "langoustine"] },
  { key: "oeufs", label: "Œufs", words: ["œuf", "oeuf"] },
  { key: "poissons", label: "Poissons", words: ["poisson", "anchois", "thon", "saumon", "truite"] },
  { key: "arachides", label: "Arachides", words: ["arachide", "cacahuète"] },
  { key: "soja", label: "Soja", words: ["soja"] },
  { key: "lait", label: "Lait", words: ["lait", "crème", "beurre", "fromage", "lactosérum", "petit-lait", "yaourt", "lactose"] },
  { key: "fruits_coque", label: "Fruits à coque", words: ["amande", "noisette", "noix", "cajou", "pécan", "pistache", "macadamia"] },
  { key: "celeri", label: "Céleri", words: ["céleri"] },
  { key: "moutarde", label: "Moutarde", words: ["moutarde"] },
  { key: "sesame", label: "Sésame", words: ["sésame"] },
  { key: "sulfites", label: "Sulfites", words: ["sulfite", "anhydride sulfureux", "métabisulfite"] },
  { key: "lupin", label: "Lupin", words: ["lupin"] },
  { key: "mollusques", label: "Mollusques", words: ["mollusque", "moule", "huître", "escargot", "calmar", "seiche"] },
];

export const STATUTS: Record<string, string> = {
  remise_directe: "Remise directe au consommateur (déclaration CERFA 13984)",
  derogation: "Dérogation à l'agrément (CERFA 13982)",
  agree: "Établissement agréé CE",
};

export const FILIERES: Record<string, string> = {
  lait: "Lait et produits laitiers",
  viande: "Viande et produits carnés",
  oeufs: "Œufs",
  vegetal: "Transformation végétale",
  autre: "Autre",
};

export const FREQUENCES: Record<string, string> = {
  jour: "Chaque jour",
  semaine: "Chaque semaine",
  mois: "Chaque mois",
  utilisation: "Après chaque utilisation",
  fabrication: "Après chaque fabrication",
};

export const DECISIONS: Record<string, string> = {
  accepte: "Acceptée",
  sous_condition: "Acceptée sous condition",
  refuse: "Refusée",
};

export const FATES: Record<string, string> = {
  libere: "Libéré (vendu normalement)",
  declasse: "Déclassé ou réutilisé",
  detruit: "Détruit",
  retire: "Retiré ou rappelé",
  sans_objet: "Sans objet (aucun produit concerné)",
};

export const SOURCES: Record<string, string> = {
  manuel: "Saisie manuelle",
  temperature: "Température hors limites",
  fabrication: "Point à surveiller hors limites",
  reception: "Réception non conforme",
  analyse: "Analyse non conforme",
  controle: "Contrôle visuel",
  reclamation: "Réclamation client",
  instrument: "Instrument de mesure hors tolérance",
};

/** Nom affichable de la marque d'identification ovale, ex. FR 46.042.001 CE */
export function ovalMark(agrement: string) {
  const a = agrement.trim().toUpperCase().replace(/^FR\s*/, "").replace(/\s*CE$/, "");
  return a ? `FR ${a} CE` : "";
}

/* ---------------- Évolution v2 : démarrage, mode d'affichage, plan, mouvements ---------------- */

export const MODES: Record<string, string> = { simplifie: "Mode simplifié", complet: "Mode complet" };

export const SELLS_TO: Record<string, string> = {
  particuliers: "Seulement aux particuliers",
  proches: "Aussi à des magasins ou restaurants proches",
  gros: "À des grossistes, ou loin",
};
export const TEAM_SIZES: Record<string, string> = { petite: "1 ou 2", moyenne: "3 à 5", grande: "6 et plus" };
export const VOLUMES: Record<string, string> = { petit: "Moins de 1 000 L", moyen: "1 000 à 5 000 L", grand: "Plus" };

/** Familles de non-conformités (écran « Signaler un problème ») */
export const NC_CATEGORIES: Record<string, string> = {
  froid: "Froid",
  nettoyage: "Nettoyage",
  nuisibles: "Nuisibles",
  personnel: "Personnel",
  matieres: "Matières reçues",
  fabrication: "Fabrication",
  analyse: "Analyse",
  materiel: "Matériel",
  eau: "Eau",
  etiquetage: "Étiquetage",
  tracabilite: "Traçabilité",
  reclamation: "Réclamation client",
};

/** Actions rapides proposées quand une température est hors limites */
export const QUICK_ACTIONS = ["Porte refermée", "Produits contrôlés", "Produits déplacés", "Frigoriste appelé"];

/** Motifs proposés quand on supprime (annule) une saisie */
export const CANCEL_REASONS = ["Erreur de frappe", "Mauvaise enceinte", "Saisie en double", "Autre"];

/** Mouvements de stock d'un lot, hors vente pro (qui reste dans la table sales). sign = effet sur le stock. */
export const MOVE_KINDS: Record<string, { label: string; sign: -1 | 0 }> = {
  casse: { label: "Cassé", sign: -1 },
  declasse: { label: "Déclassé", sign: -1 },
  boutique: { label: "Vente boutique ou marché", sign: -1 },
  salarie: { label: "Salariés", sign: -1 },
  don: { label: "Don", sign: -1 },
  perte: { label: "Perte", sign: -1 },
  analyse: { label: "Prélevé pour analyse", sign: -1 },
  inventaire: { label: "Inventaire", sign: 0 }, // quantité comptée : sert à mesurer l'écart, ne change pas le stock théorique
};

export const INSTRUMENT_KINDS: Record<string, string> = { thermometre: "Thermomètre", phmetre: "pH-mètre", autre: "Autre instrument" };

export const ENTRY_KINDS: Record<string, string> = { lait_ferme: "Lait de la ferme", matiere: "Ingrédient", emballage: "Emballage" };

/** Plafond de la dérogation à l'agrément : part de la production livrée aux professionnels */
export const DEROGATION_CEILING = 30;
export const DEROGATION_KM = 80;
