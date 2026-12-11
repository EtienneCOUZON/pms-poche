// Mise en place du PMS : statut, flexibilité, étapes recommandées et valeurs de départ.
// Contenus tirés de la fiche « Statut sanitaire de votre atelier » (ECLA Études) : instructions DGAL 2024-528 (flexibilité),
// 2014-823 (dérogation), 2022-349 (agrément), règlement 2073/2005. Ce sont des repères à confirmer avec la DD(ETS)PP.

export const isVegetalOnly = (filieres: string[]) => filieres.length > 0 && filieres.every((k) => k === "vegetal");

/** Statut sanitaire proposé : produits végétaux → déclaration simple ; sinon d'après les clients et les limites de la dérogation */
export function suggestStatut(filieres: string[], sellsTo: string, limitsOk: boolean): string {
  if (isVegetalOnly(filieres)) return "vegetal";
  if (sellsTo === "gros") return "agree";
  if (sellsTo === "proches") {
    // Œufs coquille vendus aux commerces : centre d'emballage agréé, pas de dérogation
    if (filieres.includes("oeufs")) return "agree";
    return limitsOk ? "derogation" : "agree";
  }
  return "remise_directe";
}

export const STATUT_CARD: Record<string, { tech: string; title: string; text: string; demarches: string[] }> = {
  vegetal: {
    tech: "Végétal",
    title: "Déclaration simple",
    text: "Produits végétaux. Pas d'agrément, vente à tous les clients.",
    demarches: ["Déclarer l'activité à la DD(ETS)PP avant de démarrer", "Vente possible à tous, sans limite de distance ni de volume"],
  },
  remise_directe: {
    tech: "Remise directe",
    title: "Déclaration de l'atelier",
    text: "Vente au consommateur final, sans limite de quantité ni de distance.",
    demarches: ["Déclarer l'atelier avec le cerfa 13984 avant de démarrer", "Lait cru vendu en l'état : autorisation spécifique en plus"],
  },
  derogation: {
    tech: "Dérogation",
    title: "Déclaration cerfa 13982",
    text: "Livraison de commerces locaux, dans des limites de volume et de distance.",
    demarches: ["Déclaration cerfa 13982 avant les premières livraisons", "Moins de 80 km, plafonds par semaine, produits autorisés"],
  },
  agree: {
    tech: "Agrément sanitaire",
    title: "Dossier et deux visites",
    text: "Intermédiaires, gros volumes, produits exclus, œufs vendus aux commerces.",
    demarches: ["Dossier déposé à la DD(ETS)PP, examen sous 2 mois", "Première visite, agrément conditionnel de 3 mois, puis deuxième visite"],
  },
};

/** Seuils annuels de la flexibilité, par filière (au-dessous : PMS allégé) */
export const FLEX_SEUILS: Record<string, string> = {
  lait: "2 000 000 L de lait transformés par an, ou 100 t de fromages",
  viande: "100 t de viande fraîche découpée, ou 50 t de produits carnés finis",
  oeufs: "2 000 œufs par jour (centre d'emballage)",
  vegetal: "Pas de seuil de volume : 5 personnes au plus au contact des denrées",
  autre: "Pas de seuil de volume : 5 personnes au plus au contact des denrées",
};

/** Flexibilité proposée : l'effectif décide pour les filières sans seuil, les volumes se déclarent pour les autres */
export const suggestFlex = (teamSize: string) => teamSize !== "grande";

export type Step = { key: string; label: string; hint?: string };

/** Étapes recommandées pour mettre en place le PMS, selon le statut et la flexibilité */
export function stepsFor(statut: string, flex: boolean): Step[] {
  const base: Record<string, Step[]> = {
    vegetal: [
      { key: "declarer", label: "Déclarer l'activité à la DD(ETS)PP" },
      { key: "locaux", label: "Aménager les locaux", hint: "Marche en avant, eau potable, lave-mains" },
      { key: "fiches", label: "Écrire les fiches produits et les diagrammes de fabrication" },
      { key: "valider", label: "Valider chaque fabrication", hint: "Barème de stérilisation, sucre, acidité, date de durabilité" },
      { key: "etiquettes", label: "Définir le lot et créer les étiquettes" },
      { key: "registres", label: "Tenir le cahier de fabrication et le registre des écarts" },
    ],
    remise_directe: [
      { key: "declarer", label: "Déclarer l'atelier avec le cerfa 13984", hint: "Et demander l'autorisation pour le lait cru vendu en l'état" },
      { key: "locaux", label: "Aménager les locaux", hint: "Marche en avant, sas, lave-mains, froid" },
      { key: "guide", label: "Personnaliser le guide de bonnes pratiques de votre filière" },
      { key: "analyses", label: "Écrire le plan d'analyses et faire les premières analyses" },
      { key: "dlc", label: "Justifier les DLC et créer les étiquettes" },
      { key: "formation", label: "Former le responsable du PMS" },
      { key: "registres", label: "Tenir les registres au quotidien" },
    ],
    derogation: [
      { key: "limites", label: "Vérifier les limites", hint: "Clients à moins de 80 km, plafonds par semaine, produits autorisés" },
      { key: "declarer", label: "Déclarer la dérogation avec le cerfa 13982", hint: "Avant les premières livraisons" },
      { key: "pms", label: "Mettre en place tout le PMS de la remise directe" },
      { key: "tracabilite", label: "Organiser la traçabilité vers les clients professionnels" },
      { key: "volumes", label: "Suivre les volumes livrés chaque semaine" },
      { key: "changement", label: "Refaire une déclaration en cas de changement important" },
    ],
    agree: [
      { key: "locaux", label: "Concevoir les locaux et les circuits", hint: "Plan de masse, plan des locaux" },
      { key: "dossier", label: "Constituer le dossier d'agrément", hint: "Entreprise, activité, PMS complet" },
      { key: "deposer", label: "Déposer le dossier à la DD(ETS)PP", hint: "Examen sous 2 mois" },
      { key: "visite1", label: "Première visite, puis agrément conditionnel de 3 mois" },
      { key: "enregistrer", label: "Faire fonctionner l'atelier et tenir tous les enregistrements" },
      { key: "visite2", label: "Deuxième visite en fonctionnement, puis agrément définitif" },
      { key: "ovale", label: "Apposer la marque d'identification ovale et tenir le PMS à jour" },
    ],
  };
  const steps = [...(base[statut] ?? base.remise_directe)];
  // Le PMS allégé s'appuie sur le guide de la filière ; le PMS complet s'écrit en entier
  if (flex) {
    steps.splice(Math.min(2, steps.length), 0, { key: "flex", label: "Vous appuyer sur le guide de bonnes pratiques de votre filière", hint: "PMS allégé : il peut tenir lieu d'analyse des dangers" });
  } else {
    steps.splice(Math.min(2, steps.length), 0,
      { key: "haccp", label: "Rédiger l'analyse des dangers et le plan HACCP", hint: "PMS complet : étude écrite, étape par étape" },
      { key: "maintenance", label: "Écrire le plan de maintenance et la lutte contre les nuisibles" },
    );
  }
  return steps;
}

/* ---------------- Valeurs de départ (repères du secteur) ---------------- */

export type EqRow = { name: string; min: number; max: number; hint: string };
export type ClRow = { zone: string; freq: string; product: string; method: string };
export type InRow = { name: string; kind: string; tol: number; freq: string; hint: string };
export type AnRow = { label: string; kind: "produit" | "surface"; germs: string; every: number; hint: string };
export type Defaults = { equipment: EqRow[]; cleaning: ClRow[]; instruments: InRow[]; analysis: AnRow[] };

const EQ: Record<string, EqRow[]> = {
  lait: [
    { name: "Chambre froide produits finis", min: 0, max: 4, hint: "+4 °C maximum (produits fermentés : +8 °C)" },
    { name: "Frigo lait de traite", min: 0, max: 4, hint: "Lait à +4 °C maximum" },
  ],
  viande: [
    { name: "Chambre froide viande", min: 0, max: 4, hint: "+4 °C maximum (abats +3 °C, viande hachée +2 °C)" },
    { name: "Congélateur", min: -30, max: -18, hint: "-18 °C ou moins" },
  ],
  oeufs: [{ name: "Local de stockage des œufs", min: 5, max: 18, hint: "Température stable, au-dessus de +5 °C, sans condensation" }],
  vegetal: [{ name: "Frigo produits frais", min: 0, max: 4, hint: "Produits frais découpés : +4 °C" }],
  autre: [{ name: "Chambre froide", min: 0, max: 4, hint: "+4 °C maximum" }],
};

const CL_BASE: ClRow[] = [
  { zone: "Plans de travail et matériel", freq: "fabrication", product: "Détergent-désinfectant", method: "Raclage, détergent, rinçage, désinfectant (temps de contact selon la fiche), rinçage" },
  { zone: "Sols et siphons", freq: "jour", product: "Détergent chloré", method: "Brosse, raclette" },
  { zone: "Lave-mains et poignées", freq: "jour", product: "Détergent-désinfectant", method: "Essuyage" },
  { zone: "Murs jusqu'à 2 m", freq: "semaine", product: "Détergent-désinfectant", method: "Rinçage" },
];
const CL_FROID: ClRow[] = [
  { zone: "Chambre froide : sol et étagères", freq: "semaine", product: "Détergent-désinfectant", method: "" },
  { zone: "Évaporateurs des chambres froides", freq: "mois", product: "", method: "Démontage des grilles, nettoyage" },
];
const CL_FILIERE: Record<string, ClRow[]> = {
  lait: [
    { zone: "Moules, égouttoirs et planches", freq: "fabrication", product: "Détergent-désinfectant", method: "Brossage, rinçage (Listeria)" },
    { zone: "Cave d'affinage", freq: "semaine", product: "", method: "Brossage des planches, essuyage des parois" },
  ],
  viande: [{ zone: "Hachoir démonté et poussoir", freq: "fabrication", product: "Détergent-désinfectant", method: "Démontage complet, rinçage" }],
  oeufs: [{ zone: "Calibreuse et plateaux", freq: "jour", product: "", method: "Nettoyage à sec, pas d'humidité" }],
};

const IN: Record<string, InRow[]> = {
  lait: [{ name: "pH-mètre", kind: "phmetre", tol: 0.1, freq: "utilisation", hint: "Étalonné avec les tampons pH 4 et 7" }],
  viande: [{ name: "Sonde de cuisson", kind: "thermometre", tol: 1, freq: "mois", hint: "Vérifiée dans l'eau glacée (0 °C)" }],
  vegetal: [{ name: "Réfractomètre (°Brix)", kind: "autre", tol: 1, freq: "mois", hint: "Confiture : au moins 60 % de matière sèche soluble" }],
};

const AN: Record<string, AnRow[]> = {
  lait: [
    { label: "Produits finis laitiers", kind: "produit", germs: "Listeria, salmonelles, staphylocoques, E. coli", every: 1, hint: "Lait cru : mensuel. Lait pasteurisé : trimestriel" },
    { label: "Surfaces (Listeria)", kind: "surface", germs: "Listeria spp.", every: 3, hint: "Mensuel à trimestriel selon vos résultats" },
  ],
  viande: [
    { label: "Produits finis carnés", kind: "produit", germs: "Salmonelles, Listeria, E. coli", every: 3, hint: "Semestriel à trimestriel" },
    { label: "Surfaces (Listeria)", kind: "surface", germs: "Listeria spp.", every: 3, hint: "Trimestriel, après nettoyage" },
  ],
  vegetal: [{ label: "Contrôle des produits finis", kind: "produit", germs: "Test de stabilité, moisissures, levures", every: 12, hint: "Confitures : rare (annuel). Conserves : par sondage à chaque série" }],
  autre: [{ label: "Analyse des produits finis", kind: "produit", germs: "", every: 3, hint: "À adapter avec votre laboratoire" }],
  // Œufs coquille : pas d'analyse en routine
};
const AN_DLC: AnRow = { label: "Vérification de la DLC (J0 / J final)", kind: "produit", germs: "Listeria monocytogenes", every: 3, hint: "1 à 4 fois par an et par famille de produits" };

const uniq = <T,>(rows: T[], key: (r: T) => string) => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(key(r)) ? false : (seen.add(key(r)), true)));
};

/** Valeurs de départ pour les filières choisies, avec les repères du secteur. Tout reste modifiable. */
export function defaultsFor(filieres: string[], flex: boolean): Defaults {
  const fs = filieres.length ? filieres : ["autre"];
  const equipment = uniq(fs.flatMap((k) => EQ[k] ?? []), (r) => r.name);
  const cleaning = uniq(
    [...CL_BASE, ...(equipment.length ? CL_FROID : []), ...fs.flatMap((k) => CL_FILIERE[k] ?? []), ...(flex ? [] : [{ zone: "Plafonds et luminaires", freq: "mois", product: "Détergent", method: "Essuyage" }])],
    (r) => r.zone,
  );
  const instruments = uniq(fs.flatMap((k) => IN[k] ?? []), (r) => r.name);
  const animal = fs.some((k) => k !== "vegetal");
  const analysis = uniq([...fs.flatMap((k) => AN[k] ?? []), ...(animal && fs.some((k) => k !== "oeufs") ? [AN_DLC] : [])], (r) => r.label);
  return { equipment, cleaning, instruments, analysis };
}

export const EVERY_LABEL: Record<number, string> = { 1: "Chaque mois", 2: "Tous les 2 mois", 3: "Tous les 3 mois", 6: "Tous les 6 mois", 12: "Chaque année" };
