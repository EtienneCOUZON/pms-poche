import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { all, one, run } from "@/lib/db";
import { demarchesFor } from "@/lib/onboarding";
import { FILIERES, STATUTS } from "@/lib/ref";
import { Flash, type Msg } from "@/components/ui";
import { toggleStep } from "@/app/actions/plan";

const count = async (sql: string, uid: number) => Number((await one<{ n: number }>(sql, [uid]))?.n ?? 0);

/** Textes officiels (EUR-Lex, ministère de l'Agriculture) */
const DOC = {
  r852: { t: "Règlement (CE) 852/2004", href: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32004R0852" },
  r178: { t: "Règlement (CE) 178/2002", href: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32002R0178" },
  r2073: { t: "Critères microbiologiques (CE) 2073/2005", href: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32005R2073" },
  eau: { t: "Directive (UE) 2020/2184 eau potable", href: "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32020L2184" },
  gbph: { t: "Guides de bonnes pratiques d'hygiène", href: "https://agriculture.gouv.fr/guides-de-bonnes-pratiques-dhygiene-gbph" },
  spa: { t: "Sous-produits animaux", href: "https://agriculture.gouv.fr/sous-produits-animaux" },
  rappel: { t: "RappelConso", href: "https://rappel.conso.gouv.fr" },
  declarer: { t: "Déclarer une alerte (CERFA 16243)", href: "https://mesdemarches.agriculture.gouv.fr" },
};
type Doc = keyof typeof DOC;

/** Une rubrique d'un volet : 1 ou 2 phrases, un lien vers le réglage dans l'appli, les textes de référence */
function Item({ t, children, to, docs = [] }: { t: string; children: React.ReactNode; to?: { href: string; t: string }; docs?: Doc[] }) {
  return (
    <details className="acc-item">
      <summary>{t}</summary>
      <p>{children}</p>
      <div className="acc-links">
        {to && <Link href={to.href} className="go">{to.t} →</Link>}
        {docs.map((d) => <a key={d} href={DOC[d].href} target="_blank" rel="noreferrer">{DOC[d].t}</a>)}
      </div>
    </details>
  );
}

/** Mon plan : l'atelier, le plan de suivi (ce qui alimente les relevés), puis les volets du PMS */
export default async function Plan({ searchParams }: { searchParams: Msg }) {
  const s = await requireUser();
  const m = await searchParams;
  const u = (await one<{ farm_name: string; description: string; statut: string; filieres: string }>(
    "SELECT farm_name, description, statut, filieres FROM users WHERE id = ?",
    [s.uid],
  ))!;
  const [eq, cl, mt, nu, an, au, rec] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM equipment WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM cleaning_plan WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM controls WHERE user_id = ? AND archived = 0 AND kind = 'maintenance'", s.uid),
    count("SELECT COUNT(*) AS n FROM controls WHERE user_id = ? AND archived = 0 AND kind = 'nuisibles'", s.uid),
    count("SELECT COUNT(*) AS n FROM analysis_plan WHERE user_id = ? AND archived = 0", s.uid),
    count("SELECT COUNT(*) AS n FROM controls WHERE user_id = ? AND archived = 0 AND kind = 'autre'", s.uid),
    count("SELECT COUNT(*) AS n FROM recipes WHERE user_id = ? AND archived = 0", s.uid),
  ]);
  // Démarches avant de vendre : selon le statut actuel (créées au premier affichage, cochées ensuite)
  const dem = demarchesFor(u.statut);
  for (const d of dem) {
    await run("INSERT OR IGNORE INTO setup_steps (user_id, step_key, label, hint) VALUES (?, ?, ?, ?)", [s.uid, d.key, d.label, d.hint ?? ""]);
  }
  const rows = await all<{ id: number; step_key: string; status: string }>(
    `SELECT id, step_key, status FROM setup_steps WHERE user_id = ? AND step_key IN (${dem.map(() => "?").join(",")})`,
    [s.uid, ...dem.map((d) => d.key)],
  );
  const demarches = dem.map((d) => ({ ...d, row: rows.find((r) => r.step_key === d.key)! })).filter((d) => d.row);
  const left = demarches.filter((d) => d.row.status !== "done").length;
  const filieres = u.filieres.split(",").filter((k) => k in FILIERES).map((k) => FILIERES[k]).join(", ");

  const Suivi = ({ href, t, n }: { href: string; t: string; n: number }) => (
    <li>
      <Link href={href} className="rowlink"><b>{t}</b></Link>
      <span className={n ? "pill grey" : "pill todo"}>{n || "À définir"}</span>
    </li>
  );

  return (
    <>
      <section className="panel">
        <h1>Mon plan</h1>
      </section>
      <Flash {...m} />

      <section className={left ? "card warn-soft" : "card"}>
        <div className="cardhead">
          <h2>Avant de vendre</h2>
          <span className={left ? "pill todo" : "pill"}>{left ? `${left} à faire` : "Tout est fait"}</span>
        </div>
        <ul className="checks">
          {demarches.map((d) => (
            <li key={d.key}>
              <form action={toggleStep}>
                <input type="hidden" name="id" value={d.row.id} />
                <input type="hidden" name="back" value="/plan" />
                <button type="submit" className={d.row.status === "done" ? "chk on" : "chk"} aria-pressed={d.row.status === "done"}>
                  <span className="box" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><path d="M5 12.5 10 17l9-10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <span className="tx"><b>{d.label}</b>{d.hint && <small>{d.hint}</small>}</span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="cardhead">
          <h2>Mon atelier</h2>
          <Link href="/atelier" className="btn small ghost">Modifier</Link>
        </div>
        <b className="farm">{u.farm_name}</b>
        {(u.description || filieres) && <p className="meta" style={{ margin: "2px 0 0" }}>{u.description || filieres}</p>}
        <p style={{ margin: "10px 0 0" }}><span className="pill">{STATUTS[u.statut]?.split(" (")[0] ?? "Statut à compléter"}</span></p>
      </section>

      <section className="card">
        <h2>Plan de suivi</h2>
        <ul className="list">
          <Suivi href="/plan/temperatures" t="Maîtrise des températures" n={eq} />
          <Suivi href="/plan/maintenance" t="Plan de maintenance" n={mt} />
          <Suivi href="/plan/nettoyage" t="Plan de nettoyage et désinfection" n={cl} />
          <Suivi href="/plan/nuisibles" t="Plan de gestion des nuisibles" n={nu} />
          <Suivi href="/plan/analyses" t="Plan de contrôle et d'analyse" n={an} />
          <Suivi href="/plan/autres" t="Autre" n={au} />
        </ul>
      </section>

      <Link href="/recettes" className="bigbtn alt">
        <span className="ic" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" /></svg>
        </span>
        <span className="tx"><b>Fiche produit</b><small>{rec} fiche{rec > 1 ? "s" : ""} · ingrédients, allergènes, DLC</small></span>
      </Link>

      <details className="card acc">
        <summary>Volet hygiène</summary>
        <Item t="Plan des locaux et circuits" docs={["r852", "gbph"]}>
          Un plan simple de l&apos;atelier avec le sens de circulation : du sale vers le propre, sans croisement entre matières premières, produits finis et déchets.
        </Item>
        <Item t="Plan de masse" docs={["gbph"]}>
          La situation des bâtiments sur l&apos;exploitation : atelier, stockage, points d&apos;eau, zone déchets, accès.
        </Item>
        <Item t="Eau" to={{ href: "/plan/analyses", t: "Prévoir une analyse d'eau" }} docs={["eau"]}>
          Eau potable obligatoire. Réseau public : gardez une facture. Forage ou source : analyse régulière à prévoir.
        </Item>
        <Item t="Hygiène et santé du personnel" to={{ href: "/plan/equipe", t: "Mon équipe" }} docs={["r852"]}>
          Tenue propre, lavage des mains, pas de bijoux. Une personne malade ou blessée aux mains ne manipule pas les produits.
        </Item>
        <Item t="Formation" to={{ href: "/plan/equipe", t: "Mon équipe" }} docs={["r852", "gbph"]}>
          Chaque personne est formée à l&apos;hygiène selon son poste. Gardez les attestations.
        </Item>
        <Item t="Déchets et sous-produits animaux" docs={["spa"]}>
          Déchets dans des contenants fermés, évacués souvent. Lactosérum, viandes et os : filière agréée ou usage autorisé, avec bons d&apos;enlèvement.
        </Item>
      </details>

      <details className="card acc">
        <summary>Volet gestion des risques (HACCP)</summary>
        <Item t="Analyse des dangers" to={{ href: "/recettes", t: "Fiches produits" }} docs={["r852", "gbph"]}>
          Pour chaque produit, les dangers biologiques, chimiques, physiques et allergènes, étape par étape. Le GBPH de votre filière en donne la base.
        </Item>
        <Item t="Plan HACCP" to={{ href: "/recettes", t: "Points critiques des recettes" }} docs={["r852"]}>
          Les points critiques (pH, température, durée…) avec leurs limites, leur surveillance et l&apos;action si elles sont dépassées.
        </Item>
        <Item t="Validation des barèmes" to={{ href: "/plan/analyses", t: "Plan d'analyses" }} docs={["r2073", "gbph"]}>
          Prouvez que vos couples temps et température et vos DLC sont sûrs : GBPH, tests de vieillissement ou analyses.
        </Item>
      </details>

      <details className="card acc">
        <summary>Volet traçabilité</summary>
        <Item t="Traçabilité" to={{ href: "/lots", t: "Mes lots" }} docs={["r178"]}>
          Savoir d&apos;où vient chaque matière et à quel professionnel chaque lot est parti. Fournisseurs et clients sont notés à chaque saisie.
        </Item>
        <Item t="Retrait, alerte et rappel" to={{ href: "/non-conformites/nouvelle", t: "Signaler une non-conformité" }} docs={["r178", "declarer", "rappel"]}>
          Produit dangereux déjà vendu : retirez le lot, prévenez la DDPP et vos clients. Rappel auprès des consommateurs si besoin.
        </Item>
      </details>
    </>
  );
}
