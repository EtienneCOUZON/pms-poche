/**
 * Import des relevés précédents : catégories et champs.
 * Partagé par le serveur (contrôle et enregistrement) et par le navigateur (correspondance des colonnes d'un fichier Excel).
 */
import { DECISIONS, ENTRY_KINDS, FATES, NC_CATEGORIES } from "@/lib/ref";

export type FieldType = "date" | "time" | "text" | "number" | "bool" | "choice" | "ref";
/** ref : élément existant du compte (enceinte, instrument, fiche produit), choisi dans une liste */
export type RefKind = "equipment" | "instrument" | "recipe";

export type Field = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  /** Intitulés de colonne reconnus (en plus du libellé), sans accents ni majuscules */
  aliases: string[];
  choices?: Record<string, string>;
  ref?: RefKind;
};

export type ImportCat = {
  key: string;
  label: string;
  group: "Relevés" | "Lots et traçabilité";
  desc: string;
  fields: Field[];
};

const DATE: Field = {
  key: "date", label: "Date", type: "date", required: true,
  aliases: ["date", "jour", "le", "date du releve", "date releve", "date et heure", "horodatage", "date heure"],
};
const HEURE: Field = { key: "heure", label: "Heure", type: "time", hint: "sans heure : 12:00", aliases: ["heure", "h", "horaire", "heure du releve"] };
const AUTEUR: Field = {
  key: "auteur", label: "Fait par", type: "text",
  aliases: ["fait par", "auteur", "visa", "operateur", "nom", "initiales", "signature", "par", "responsable", "qui", "saisi par"],
};
const CONFORME: Field = {
  key: "conforme", label: "Conforme", type: "bool", hint: "oui / non (vide : conforme)",
  aliases: ["conforme", "conformite", "ok", "etat", "resultat", "c nc", "c/nc", "statut"],
};
const NOTES: Field = { key: "notes", label: "Remarques", type: "text", aliases: ["remarques", "remarque", "commentaire", "commentaires", "observations", "observation", "notes", "note"] };

export const IMPORT_CATS: ImportCat[] = [
  {
    key: "temperatures",
    label: "Températures",
    group: "Relevés",
    desc: "Relevés des frigos, chambres froides, caves",
    fields: [
      DATE, HEURE,
      { key: "enceinte", label: "Enceinte", type: "ref", ref: "equipment", required: true, aliases: ["enceinte", "frigo", "frigidaire", "chambre froide", "equipement", "appareil", "lieu", "congelateur", "vitrine", "meuble"] },
      { key: "temperature", label: "Température (°C)", type: "number", required: true, aliases: ["temperature", "temp", "t", "t c", "temperature c", "temp c", "degres", "valeur", "releve", "mesure"] },
      { key: "action", label: "Action corrective", type: "text", aliases: ["action corrective", "action", "actions", "mesure corrective", "commentaire", "remarque", "observations"] },
      AUTEUR,
    ],
  },
  {
    key: "nettoyages",
    label: "Nettoyage et désinfection",
    group: "Relevés",
    desc: "Zones nettoyées, conformes ou non",
    fields: [
      DATE, HEURE,
      { key: "zone", label: "Zone nettoyée", type: "text", required: true, aliases: ["zone", "zone nettoyee", "surface", "local", "element", "materiel", "piece", "poste", "quoi"] },
      CONFORME,
      { ...NOTES, aliases: [...NOTES.aliases, "produit", "produit utilise"] },
      AUTEUR,
    ],
  },
  {
    key: "controles",
    label: "Maintenance, nuisibles et autres contrôles",
    group: "Relevés",
    desc: "Entretiens, passages du dératiseur, contrôles divers",
    fields: [
      DATE, HEURE,
      { key: "type", label: "Type", type: "choice", choices: { maintenance: "Maintenance", nuisibles: "Nuisibles", autre: "Autre" }, hint: "maintenance, nuisibles ou autre (vide : autre)", aliases: ["type", "categorie", "nature", "famille", "plan"] },
      { key: "intitule", label: "Intitulé", type: "text", required: true, aliases: ["intitule", "controle", "libelle", "objet", "description", "intervention", "operation", "tache"] },
      { key: "valeur", label: "Valeur", type: "text", aliases: ["valeur", "mesure", "resultat", "releve", "constat"] },
      CONFORME, NOTES, AUTEUR,
    ],
  },
  {
    key: "mesures",
    label: "Mesures de contrôle",
    group: "Relevés",
    desc: "Vérification des thermomètres et du pH-mètre",
    fields: [
      DATE, HEURE,
      { key: "instrument", label: "Instrument", type: "ref", ref: "instrument", required: true, aliases: ["instrument", "thermometre", "appareil", "sonde", "ph metre", "phmetre", "equipement"] },
      { key: "lecture", label: "Valeur affichée", type: "number", required: true, hint: "pH-mètre : valeur lue dans le tampon pH 7", aliases: ["valeur affichee", "lecture", "valeur lue", "affiche", "lu", "mesure", "valeur instrument", "valeur"] },
      { key: "reference", label: "Valeur de référence", type: "number", hint: "pH-mètre : 7 si vide", aliases: ["reference", "valeur de reference", "sonde de reference", "etalon", "thermometre de reference", "attendu"] },
      AUTEUR,
    ],
  },
  {
    key: "analyses",
    label: "Analyses",
    group: "Relevés",
    desc: "Résultats de laboratoire",
    fields: [
      { ...DATE, label: "Date de prélèvement", aliases: [...DATE.aliases, "date de prelevement", "prelevement", "preleve le", "date prelevement"] },
      { key: "objet", label: "Objet analysé", type: "text", required: true, aliases: ["objet", "produit", "echantillon", "matrice", "surface", "objet analyse", "designation", "nature"] },
      { key: "lot", label: "N° de lot", type: "text", aliases: ["lot", "n° de lot", "numero de lot", "no lot", "n lot"] },
      { key: "germe", label: "Germe ou paramètre", type: "text", required: true, aliases: ["germe", "germes", "parametre", "critere", "recherche", "micro organisme", "analyse"] },
      { key: "resultat", label: "Résultat", type: "text", required: true, aliases: ["resultat", "valeur", "ufc", "ufc g", "resultat ufc g"] },
      { ...CONFORME, hint: "oui / non (vide : déduit du résultat, sinon conforme)", aliases: ["conforme", "conformite", "interpretation", "avis", "c nc", "statut"] },
      { key: "labo", label: "Laboratoire", type: "text", aliases: ["laboratoire", "labo", "lab"] },
      { key: "rapport", label: "N° de rapport", type: "text", aliases: ["rapport", "n° de rapport", "numero de rapport", "bulletin", "reference rapport", "n rapport"] },
    ],
  },
  {
    key: "non-conformites",
    label: "Non-conformités",
    group: "Relevés",
    desc: "Problèmes, actions, clôture",
    fields: [
      DATE,
      { key: "description", label: "Description", type: "text", required: true, aliases: ["description", "probleme", "non conformite", "anomalie", "constat", "ecart", "nature du probleme", "objet"] },
      { key: "categorie", label: "Catégorie", type: "choice", choices: NC_CATEGORIES, hint: "froid, nettoyage, nuisibles…", aliases: ["categorie", "famille", "type", "nature"] },
      { key: "niveau", label: "Niveau (1 à 3)", type: "number", aliases: ["niveau", "gravite", "criticite"] },
      { key: "lots", label: "Lots concernés", type: "text", aliases: ["lots concernes", "lots", "lot", "n° de lot", "produits concernes"] },
      { key: "action", label: "Action corrective", type: "text", aliases: ["action corrective", "action", "actions", "mesure corrective", "traitement", "mesures prises"] },
      { key: "devenir", label: "Devenir des produits", type: "choice", choices: FATES, aliases: ["devenir", "devenir des produits", "decision", "sort des produits"] },
      { key: "prevention", label: "Action préventive", type: "text", aliases: ["action preventive", "prevention", "mesure preventive"] },
      { key: "cloture", label: "Date de clôture", type: "date", hint: "vide : non-conformité encore ouverte", aliases: ["date de cloture", "cloture", "cloturee le", "cloture le", "date cloture", "fermee le"] },
      AUTEUR,
    ],
  },
  {
    key: "lots",
    label: "Lots fabriqués",
    group: "Lots et traçabilité",
    desc: "Fabrications passées, avec DLC et matières premières",
    fields: [
      { ...DATE, label: "Date de fabrication", aliases: [...DATE.aliases, "date de fabrication", "fabrique le", "fabrication", "date fab"] },
      { key: "produit", label: "Produit (fiche produit)", type: "ref", ref: "recipe", required: true, aliases: ["produit", "recette", "fiche produit", "designation", "article", "fromage"] },
      { key: "code", label: "N° de lot", type: "text", hint: "vide : numéro créé comme dans Fabrication", aliases: ["n° de lot", "lot", "numero de lot", "code", "code lot", "no lot", "n lot"] },
      { key: "quantite", label: "Quantité", type: "text", aliases: ["quantite", "qte", "nombre", "nb", "pieces", "quantite fabriquee"] },
      { key: "dlc", label: "DLC ou DDM", type: "date", hint: "vide : calculée avec la fiche produit", aliases: ["dlc", "ddm", "date limite", "dluo", "a consommer avant"] },
      { key: "matieres", label: "Matières premières", type: "text", aliases: ["matieres premieres", "matieres", "lots de matieres", "ingredients", "lait", "origine", "lots matieres premieres"] },
      NOTES, AUTEUR,
    ],
  },
  {
    key: "entrees",
    label: "Entrées et réceptions",
    group: "Lots et traçabilité",
    desc: "Lait, ingrédients, emballages reçus",
    fields: [
      { ...DATE, aliases: [...DATE.aliases, "date de reception", "recu le", "reception", "date livraison"] },
      { key: "type", label: "Type", type: "choice", choices: ENTRY_KINDS, hint: "lait de la ferme, ingrédient ou emballage (vide : ingrédient)", aliases: ["type", "categorie", "nature", "famille"] },
      { key: "produit", label: "Produit", type: "text", required: true, aliases: ["produit", "designation", "article", "matiere", "ingredient", "libelle"] },
      { key: "fournisseur", label: "Fournisseur", type: "text", hint: "créé s'il n'existe pas", aliases: ["fournisseur", "provenance", "origine", "fabricant", "vendeur"] },
      { key: "lot", label: "N° de lot", type: "text", aliases: ["lot", "n° de lot", "numero de lot", "no lot", "n lot"] },
      { key: "dlc", label: "DLC", type: "text", aliases: ["dlc", "ddm", "dluo", "date limite"] },
      { key: "quantite", label: "Quantité", type: "text", aliases: ["quantite", "qte", "volume", "poids", "litres", "kg"] },
      { key: "temperature", label: "Température (°C)", type: "number", aliases: ["temperature", "temp", "t", "t c", "temp c", "temperature a reception"] },
      { ...CONFORME, label: "Aspect conforme", aliases: ["conforme", "aspect", "etat", "controle visuel", "visuel", "ok"] },
      { key: "decision", label: "Décision", type: "choice", choices: DECISIONS, hint: "vide : acceptée si conforme", aliases: ["decision", "acceptation", "accepte"] },
      { key: "bl", label: "N° de bon de livraison", type: "text", aliases: ["bl", "n° bl", "bon de livraison", "facture", "n° de bl", "reference bl"] },
      AUTEUR,
    ],
  },
  {
    key: "ventes",
    label: "Ventes aux professionnels",
    group: "Lots et traçabilité",
    desc: "Lots livrés à des clients (traçabilité aval)",
    fields: [
      { ...DATE, label: "Date de vente", aliases: [...DATE.aliases, "date de vente", "date de livraison", "livre le", "vendu le"] },
      { key: "lot", label: "N° de lot", type: "text", required: true, hint: "lot déjà enregistré dans Mes lots", aliases: ["lot", "n° de lot", "numero de lot", "no lot", "n lot", "code lot"] },
      { key: "client", label: "Client", type: "text", required: true, hint: "créé s'il n'existe pas", aliases: ["client", "acheteur", "destinataire", "magasin", "restaurant", "nom du client"] },
      { key: "quantite", label: "Quantité", type: "text", aliases: ["quantite", "qte", "nombre", "nb", "pieces"] },
      { key: "temperature", label: "Température (°C)", type: "number", aliases: ["temperature", "temp", "t", "t c", "temp c", "t depart"] },
      { key: "bl", label: "N° de bon de livraison", type: "text", aliases: ["bl", "n° bl", "bon de livraison", "facture", "n° de bl"] },
      AUTEUR,
    ],
  },
];

export const catOf = (key: string) => IMPORT_CATS.find((c) => c.key === key);

/** "Température (°C)" → "temperature c" : minuscules, sans accents ni ponctuation (° compris) */
export function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/n°|no\./g, "n ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Colonne du fichier → champ : d'abord le libellé ou un intitulé reconnu à l'identique, puis un intitulé contenu dans la colonne.
 * Chaque champ n'est attribué qu'une fois.
 */
export function autoMatch(headers: string[], fields: Field[]): (string | "")[] {
  const out: (string | "")[] = headers.map(() => "");
  const used = new Set<string>();
  const names = (f: Field) => [norm(f.label), ...f.aliases.map(norm)];
  // 1. Égalité exacte
  headers.forEach((h, i) => {
    const n = norm(h);
    if (!n) return;
    const f = fields.find((x) => !used.has(x.key) && names(x).includes(n));
    if (f) {
      out[i] = f.key;
      used.add(f.key);
    }
  });
  // 2. Intitulé contenu dans la colonne (mots entiers), le plus long d'abord
  headers.forEach((h, i) => {
    if (out[i]) return;
    const n = ` ${norm(h)} `;
    let best: { key: string; len: number } | null = null;
    for (const f of fields) {
      if (used.has(f.key)) continue;
      for (const a of names(f)) {
        if (a.length >= 2 && n.includes(` ${a} `) && (!best || a.length > best.len)) best = { key: f.key, len: a.length };
      }
    }
    if (best) {
      out[i] = best.key;
      used.add(best.key);
    }
  });
  return out;
}

/** Valeur d'un fichier → élément existant (enceinte, instrument, fiche produit) : nom identique, puis nom contenu */
export function matchRef(value: string, items: { id: number; name: string; code?: string }[]): number | null {
  const n = norm(value);
  if (!n) return null;
  const exact = items.find((i) => norm(i.name) === n || (i.code && norm(i.code) === n));
  if (exact) return exact.id;
  const inside = items.filter((i) => {
    const m = norm(i.name);
    return m.length >= 2 && (` ${n} `.includes(` ${m} `) || ` ${m} `.includes(` ${n} `));
  });
  return inside.length === 1 ? inside[0].id : null;
}
