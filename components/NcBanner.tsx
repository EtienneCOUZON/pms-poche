"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Bandeau rouge sous le menu tant qu'il reste des non-conformités ouvertes (masqué dans les non-conformités) */
export default function NcBanner({ count, first }: { count: number; first: { id: number; description: string } | null }) {
  if (usePathname().startsWith("/non-conformites") || count === 0) return null;
  // Une seule : on va directement à sa fiche
  const href = count === 1 && first ? `/non-conformites/${first.id}` : "/non-conformites";
  return (
    <Link href={href} className="topband nc no-print">
      <span className="in">
        <span className="n" aria-hidden="true">{count}</span>
        <span className="t">
          <b>{count === 1 ? "1 non-conformité à clôturer" : `${count} non-conformités à clôturer`}</b>
          {first && <span className="d">{count > 1 ? "Dernière : " : ""}{first.description}</span>}
        </span>
        <span className="go" aria-hidden="true">›</span>
      </span>
    </Link>
  );
}
