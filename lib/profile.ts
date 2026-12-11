import { one } from "@/lib/db";
import { FILIERES, STATUTS } from "@/lib/ref";


export type Profile = {
  onboarded: boolean;
  farm: string;
  filieres: string[];
  statut: string;
  sellsTo: string;
  teamSize: string;
  volume: string;
  address: string;
  flex: boolean;
  limitsOk: boolean;
};

type Row = {
  onboarded: number; farm_name: string; filieres: string; statut: string; sells_to: string;
  team_size: string; volume: string; address: string; flex: number; limits_ok: number;
};

/** Profil de l'atelier : sert à choisir les modèles de départ */
export async function getProfile(uid: number): Promise<Profile> {
  const r = await one<Row>(
    "SELECT onboarded, farm_name, filieres, statut, sells_to, team_size, volume, address, flex, limits_ok FROM users WHERE id = ?",
    [uid],
  );
  return {
    onboarded: r ? Number(r.onboarded) === 1 : true,
    farm: r?.farm_name ?? "",
    filieres: (r?.filieres ?? "").split(",").filter(Boolean),
    statut: r?.statut ?? "remise_directe",
    sellsTo: r?.sells_to ?? "",
    teamSize: r?.team_size ?? "",
    volume: r?.volume ?? "",
    address: r?.address ?? "",
    flex: r ? Number(r.flex) === 1 : true,
    limitsOk: r ? Number(r.limits_ok) === 1 : true,
  };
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
  const statut = p.statut === "vegetal" ? "avec déclaration simple" : p.statut === "agree" ? "agréé" : p.statut === "derogation" ? "en dérogation à l'agrément" : "en remise directe";
  return `${size} ${NOUNS[first] ?? NOUNS.autre} ${statut}`;
}

export function statutNote(statut: string): string {
  if (statut === "vegetal") return "Statut : déclaration simple. Produits végétaux : pas d'agrément, vente à tous les clients.";
  if (statut === "agree") return "Statut : agrément sanitaire CE.";
  if (statut === "derogation") return "Statut : dérogation à l'agrément (Cerfa 13982). Vous semblez pouvoir bénéficier de la flexibilité, à confirmer avec votre DDPP.";
  return "Statut : déclaration (Cerfa 13984). Vous semblez pouvoir bénéficier de la flexibilité, à confirmer avec votre DDPP.";
}

export { FILIERES, STATUTS };
