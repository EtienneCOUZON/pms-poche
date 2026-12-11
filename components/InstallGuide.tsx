import type { Platform } from "@/lib/install";

const Share = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: "-2px" }}>
    <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
);

/** Comment installer l'appli, selon le téléphone ou l'ordinateur */
export default function InstallGuide({ platform, host }: { platform: Platform; host: string }) {
  if (platform === "ios") {
    return <>Dans Safari, touchez <b>Partager</b> <Share />, puis <b>Sur l&apos;écran d&apos;accueil</b>.</>;
  }
  if (platform === "android") {
    return <>Ouvrez le menu <b>⋮</b> du navigateur, puis <b>Installer l&apos;application</b> (ou <b>Ajouter à l&apos;écran d&apos;accueil</b>).</>;
  }
  return <>Mon PMS est fait pour le téléphone. Ouvrez <b>{host}</b> sur votre mobile, puis ajoutez-le à l&apos;écran d&apos;accueil.</>;
}
