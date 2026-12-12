import { fr } from "@/lib/dates";
import { EVERY_LABEL } from "@/lib/onboarding";
import { KIND_LABEL, kindOf, type PlanInfo, type PointDone } from "@/lib/analyses";

/** Résumé d'une analyse du plan, en lecture seule */
export function AnalysisSummary({ p }: { p: Pick<PlanInfo, "target_kind" | "every_months" | "germs" | "description" | "lab"> & { recipe?: string | null } }) {
  const rows: [string, string][] = [
    ["Catégorie", KIND_LABEL[kindOf(p.target_kind)]],
    ["Produit", p.recipe ?? ""],
    ["Fréquence", EVERY_LABEL[Number(p.every_months)] ?? "Chaque mois"],
    ["Germes recherchés", p.germs],
    ["Laboratoire", p.lab],
    ["Description", p.description],
  ];
  return (
    <dl className="sumlist">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

/** Prélèvements validés, en lecture seule */
export function DonePoints({ pts }: { pts: PointDone[] }) {
  return (
    <ul className="ptdone">
      {pts.map((d) => (
        <li key={d.id} className={d.done ? "ok" : "ko"}>
          <span className="mk" aria-hidden="true">{d.done ? "✓" : "✗"}</span>
          <span>
            <b>{d.label}</b>
            <small>{d.lot ? `Lot ${d.lot} · ` : ""}{d.done ? "Fait" : "Non fait"} le {fr(d.created_at.slice(0, 10))} à {d.created_at.slice(11, 16)}{d.author ? ` · ${d.author}` : ""}{d.comment ? ` · ${d.comment}` : ""}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
