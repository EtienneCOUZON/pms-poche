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
};

/** Nom affichable de la marque d'identification ovale, ex. FR 46.042.001 CE */
export function ovalMark(agrement: string) {
  const a = agrement.trim().toUpperCase().replace(/^FR\s*/, "").replace(/\s*CE$/, "");
  return a ? `FR ${a} CE` : "";
}
