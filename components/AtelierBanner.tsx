"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Bandeau sous le menu tant que la fiche atelier n'est pas complète (masqué sur la fiche elle-même) */
export default function AtelierBanner() {
  if (usePathname().startsWith("/atelier")) return null;
  return (
    <Link href="/atelier" className="topband no-print">
      <span className="in">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2.5 20h19zM12 10v4.5M12 17.5v.01" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span><b>Complétez votre fiche atelier</b> : adresse, statut sanitaire, responsable du PMS</span>
        <span className="go" aria-hidden="true">›</span>
      </span>
    </Link>
  );
}
