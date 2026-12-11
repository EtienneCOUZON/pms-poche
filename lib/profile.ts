import { one } from "@/lib/db";
import { FILIERES, STATUTS } from "@/lib/ref";

export type Mode = "simplifie" | "complet";

export type Profile = {
  onboarded: boolean;
  mode: Mode;
  farm: string;
  filieres: string[];
  statut: string;
  sellsTo: string;
  teamSize: string;
  volume: string;
  address: string;
};

type Row = {
  onboarded: number; mode: string; farm_name: string; filieres: string; statut: string; sells_to: string;
  team_size: string; volume: string; address: string;
};

/** Profil de l'atelier : sert à choisir le mode d'affichage et les modèles de départ */
export async function getProfile(uid: number): Promise<Profile> {
  const r = await one<Row>(
    "SELECT onboarded, mode, farm_name, filieres, statut, sells_to, team_size, volume, address FROM users WHERE id = ?",
    [uid],
  );
  return {
    onboarded: r ? Number(r.onboarded) === 1 : true,
    mode: r?.mode === "simplifie" ? "simplifie" : "complet",
    farm: r?.farm_name ?? "",
    filieres: (r?.filieres ?? "").split(",").filter(Boolean),
    statut: r?.statut ?? "remise_directe",
    sellsTo: r?.sells_to ?? "",
    teamSize: r?.team_size ?? "",
    volume: r?.volume ?? "",
    address: r?.address ?? "",
  };
}

/** Statut sanitaire proposé d'après « À qui vendez-vous ? » (à confirmer avec la DDPP) */
export function suggestStatut(sellsTo: string): string {
  if (sellsTo === "gros") return "agree";
  if (sellsTo === "proches") return "derogation";
  return "remise_directe";
}

/** Mode proposé : simplifié pour un petit atelier non agréé, complet sinon */
export function suggestMode(statut: string, teamSize: string, volume: string): Mode {
  if (statut === "agree" || teamSize === "grande" || volume === "grand") return "complet";
  return "simplifie";
}

const NOUNS: Record<string, string> = {
  lait: "fromager",
  viande: "de transformation de viande",
  oeufs: "d'ovoproduits",
  vegetal: "de transformation végétale",
  autre: "de transformation",
};

/** « Petit atelier fromager en remise directe » */
export function profileTitle(p: Pick<Profile, "filieres" | "statut" | "teamSize">): string {
  const first = p.filieres[0] ?? "autre";
  const size = p.teamSize === "grande" ? "Atelier" : "Petit atelier";
  const statut = p.statut === "agree" ? "agréé" : p.statut === "derogation" ? "en dérogation à l'agrément" : "en remise directe";
  return `${size} ${NOUNS[first] ?? NOUNS.autre} ${statut}`;
}

export function statutNote(statut: string): string {
  if (statut === "agree") return "Statut : agrément sanitaire CE. Le mode complet est conseillé.";
  if (statut === "derogation") return "Statut : dérogation à l'agrément (Cerfa 13982). Vous semblez pouvoir bénéficier de la flexibilité, à confirmer avec votre DDPP.";
  return "Statut : déclaration (Cerfa 13984). Vous semblez pouvoir bénéficier de la flexibilité, à confirmer avec votre DDPP.";
}

export { FILIERES, STATUTS };

/** Ce qui est affiché selon le mode. Les données restent saisissables : on masque seulement l'accès. */
export const SIMPLE_HIDDEN = ["nettoyage", "mesures", "bilan"] as const;
export const visible = (mode: Mode, feature: (typeof SIMPLE_HIDDEN)[number]) => mode === "complet" || !SIMPLE_HIDDEN.includes(feature);
