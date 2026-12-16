"use client";

import { useMemo, useState } from "react";
import { autoMatch, catOf, matchRef } from "@/lib/import-defs";
import { readSheets, type Sheet } from "@/lib/sheet";
import { importBatch } from "@/app/actions/import";

type Item = { id: number; name: string; code?: string };
type Result = { added: number; skipped: number; errors: { line: number; msg: string }[] };

const CHUNK = 250;

/**
 * Import d'un fichier Excel ou CSV : 1. choix du fichier, 2. correspondance colonnes → champs (proposée automatiquement),
 * 3. correspondance des enceintes, instruments ou produits du fichier avec ceux du compte, 4. aperçu, 5. import par paquets.
 */
export default function ImportFile({ cat, refs }: { cat: string; refs: Record<string, Item[]> }) {
  const def = catOf(cat)!;
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState<string[]>([]);
  const [refMap, setRefMap] = useState<Record<string, Record<string, string>>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const sheet = sheets[sheetIdx];

  const choose = (s: Sheet[], i: number) => {
    setSheetIdx(i);
    setMap(s[i] ? autoMatch(s[i].headers, def.fields) : []);
    setRefMap({});
    setResult(null);
  };

  const onFile = async (file: File | undefined) => {
    setErr("");
    setResult(null);
    setSheets([]);
    if (!file) return;
    setFileName(file.name);
    try {
      const s = (await readSheets(file)).filter((x) => x.rows.length > 0);
      if (!s.length) throw new Error("Aucune ligne trouvée : la première ligne du tableau doit contenir les intitulés des colonnes.");
      setSheets(s);
      choose(s, 0);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Fichier illisible.");
    }
  };

  // Champ → colonne
  const colOf = useMemo(() => {
    const m: Record<string, number> = {};
    map.forEach((k, i) => {
      if (k && m[k] === undefined) m[k] = i;
    });
    return m;
  }, [map]);
  const missing = def.fields.filter((f) => f.required && colOf[f.key] === undefined);
  const dupes = def.fields.filter((f) => map.filter((k) => k === f.key).length > 1);

  // Valeurs du fichier pour les champs « ref » : correspondance proposée, modifiable
  const refFields = def.fields.filter((f) => f.type === "ref" && colOf[f.key] !== undefined);
  const refValues = useMemo(() => {
    const out: Record<string, { value: string; n: number; auto: string }[]> = {};
    if (!sheet) return out;
    for (const f of refFields) {
      const counts = new Map<string, number>();
      for (const r of sheet.rows) {
        const v = r.cells[colOf[f.key]] ?? "";
        if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
      }
      out[f.key] = [...counts.entries()].map(([value, n]) => {
        const id = matchRef(value, refs[f.key] ?? []);
        return { value, n, auto: id === null ? "" : `@${id}` };
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, colOf, refs]);
  const refChoice = (k: string, value: string) => refMap[k]?.[value] ?? refValues[k]?.find((x) => x.value === value)?.auto ?? "";
  const unmatched = refFields.flatMap((f) => (refValues[f.key] ?? []).filter((x) => !refChoice(f.key, x.value)));

  const rowValues = (cells: string[]) => {
    const v: Record<string, string> = {};
    for (const f of def.fields) {
      const i = colOf[f.key];
      if (i === undefined) continue;
      const raw = cells[i] ?? "";
      v[f.key] = f.type === "ref" && raw ? refChoice(f.key, raw) || raw : raw;
    }
    return v;
  };

  // Lignes dont la valeur « ref » est laissée sans correspondance : non importées
  const ignored = (cells: string[]) => refFields.some((f) => {
    const raw = cells[colOf[f.key]] ?? "";
    return raw && refMap[f.key]?.[raw] === "-";
  });

  const run = async () => {
    if (!sheet) return;
    setBusy(true);
    setErr("");
    setProgress(0);
    const rows = sheet.rows.filter((r) => !ignored(r.cells)).map((r) => ({ line: r.line, v: rowValues(r.cells) }));
    const total: Result = { added: 0, skipped: 0, errors: [] };
    try {
      for (let i = 0; i < rows.length; i += CHUNK) {
        const r = await importBatch(cat, rows.slice(i, i + CHUNK));
        total.added += r.added;
        total.skipped += r.skipped;
        total.errors.push(...r.errors);
        setProgress(Math.min(rows.length, i + CHUNK) / rows.length);
      }
    } catch {
      setErr("L'envoi a été interrompu (réseau ?). Relancez l'import : les lignes déjà importées ne seront pas doublées.");
    }
    setResult(total);
    setBusy(false);
  };

  const preview = sheet ? sheet.rows.slice(0, 3) : [];
  const fieldsShown = def.fields.filter((f) => colOf[f.key] !== undefined);

  return (
    <>
      <section className="card">
        <h2>1. Choisir le fichier</h2>
        <p className="meta">Excel (.xlsx) ou CSV. La première ligne du tableau doit contenir les intitulés des colonnes.</p>
        <input type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(e) => onFile(e.target.files?.[0])} style={{ marginTop: 10 }} />
        {err && <p className="flash err" role="alert" style={{ marginTop: 12 }}>{err}</p>}
        {sheet && (
          <p className="hint">
            {fileName} · {sheet.rows.length} ligne{sheet.rows.length > 1 ? "s" : ""}
          </p>
        )}
        {sheets.length > 1 && (
          <>
            <label htmlFor="imp-sheet">Feuille</label>
            <select id="imp-sheet" value={sheetIdx} onChange={(e) => choose(sheets, Number(e.target.value))}>
              {sheets.map((s, i) => (
                <option key={i} value={i}>{s.name} ({s.rows.length} lignes)</option>
              ))}
            </select>
          </>
        )}
      </section>

      {sheet && (
        <section className="card">
          <h2>2. Faire correspondre les colonnes</h2>
          <p className="meta">Nous avons rapproché les intitulés de votre fichier de nos champs. Vérifiez et corrigez si besoin.</p>
          <div className="impmap">
            {sheet.headers.map((h, i) => {
              const sample = sheet.rows.find((r) => r.cells[i])?.cells[i] ?? "";
              return (
                <div key={i} className="impcol">
                  <div>
                    <b>{h || `Colonne ${i + 1}`}</b>
                    <div className="meta">{sample ? `ex. ${sample.slice(0, 40)}` : "vide"}</div>
                  </div>
                  <select
                    aria-label={`Champ pour la colonne ${h || i + 1}`}
                    value={map[i] ?? ""}
                    onChange={(e) => {
                      const m = [...map];
                      m[i] = e.target.value;
                      setMap(m);
                      setResult(null);
                    }}
                    className={map[i] ? "on" : undefined}
                  >
                    <option value="">Ne pas importer</option>
                    {def.fields.map((f) => (
                      <option key={f.key} value={f.key}>{f.label}{f.required ? " *" : ""}</option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          {missing.length > 0 && (
            <p className="flash err" style={{ marginTop: 12 }}>
              Champ obligatoire sans colonne : {missing.map((f) => f.label).join(", ")}.
            </p>
          )}
          {dupes.length > 0 && (
            <p className="flash err" style={{ marginTop: 12 }}>
              Plusieurs colonnes pour : {dupes.map((f) => f.label).join(", ")}. Seule la première sera utilisée.
            </p>
          )}
          <details style={{ marginTop: 12 }}>
            <summary>Nos champs et les valeurs attendues</summary>
            <ul className="meta" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              {def.fields.map((f) => (
                <li key={f.key}>
                  <b>{f.label}</b>{f.required ? " (obligatoire)" : ""}{f.hint ? ` : ${f.hint}` : ""}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}

      {sheet && refFields.length > 0 && (
        <section className="card">
          <h2>3. Faire correspondre les noms</h2>
          {refFields.map((f) => (
            <div key={f.key} style={{ marginTop: 8 }}>
              <p className="meta">
                Chaque {f.label.toLowerCase()} de votre fichier, avec celle{f.ref === "recipe" ? " de vos fiches produits" : " de votre plan"} :
              </p>
              {(refs[f.key] ?? []).length === 0 && (
                <p className="flash err">Aucune {f.label.toLowerCase()} dans votre compte : créez-la d&apos;abord dans {f.ref === "recipe" ? "Fiches produits" : "Mon plan"}.</p>
              )}
              <div className="impmap">
                {(refValues[f.key] ?? []).map((x) => (
                  <div key={x.value} className="impcol">
                    <div>
                      <b>{x.value}</b>
                      <div className="meta">{x.n} ligne{x.n > 1 ? "s" : ""}</div>
                    </div>
                    <select
                      aria-label={`Correspondance pour ${x.value}`}
                      value={refChoice(f.key, x.value)}
                      onChange={(e) => setRefMap({ ...refMap, [f.key]: { ...refMap[f.key], [x.value]: e.target.value } })}
                      className={refChoice(f.key, x.value) && refChoice(f.key, x.value) !== "-" ? "on" : "off"}
                    >
                      <option value="">À choisir…</option>
                      {(refs[f.key] ?? []).map((i) => (
                        <option key={i.id} value={`@${i.id}`}>{i.name}</option>
                      ))}
                      <option value="-">Ne pas importer ces lignes</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {unmatched.length > 0 && (
            <p className="flash err" style={{ marginTop: 12 }}>
              {unmatched.length} nom{unmatched.length > 1 ? "s" : ""} à faire correspondre.
            </p>
          )}
        </section>
      )}

      {sheet && missing.length === 0 && (
        <section className="card">
          <h2>{refFields.length ? "4" : "3"}. Vérifier et importer</h2>
          <p className="meta">Aperçu des premières lignes, telles qu&apos;elles seront enregistrées :</p>
          {preview.map((r) => {
            const v = rowValues(r.cells);
            if (ignored(r.cells)) {
              return (
                <dl key={r.line} className="impprev">
                  <dt>Ligne {r.line}</dt>
                  <dd className="meta">Non importée (vous l&apos;avez écartée).</dd>
                </dl>
              );
            }
            return (
              <dl key={r.line} className="impprev">
                <dt>Ligne {r.line}</dt>
                {fieldsShown.map((f) => {
                  let shown = v[f.key] ?? "";
                  if (f.type === "ref" && shown.startsWith("@")) shown = refs[f.key]?.find((i) => `@${i.id}` === shown)?.name ?? shown;
                  return (
                    <dd key={f.key}>
                      <span>{f.label}</span> {shown || "—"}
                    </dd>
                  );
                })}
              </dl>
            );
          })}
          <p className="hint">
            Les lignes déjà présentes (même date, mêmes valeurs) sont ignorées : vous pouvez réimporter le même fichier sans doublon.
            {cat === "temperatures" || cat === "nettoyages" || cat === "controles" || cat === "mesures"
              ? " Les relevés hors limites importés n'ouvrent pas de non-conformité : importez-les dans « Non-conformités »."
              : ""}
          </p>
          <button className="btn" type="button" disabled={busy || unmatched.length > 0} onClick={run}>
            {busy ? `Import en cours… ${Math.round(progress * 100)} %` : `Importer ${sheet.rows.filter((r) => !ignored(r.cells)).length} lignes`}
          </button>
        </section>
      )}

      {result && (
        <section className={`card ${result.errors.length ? "warn" : "soft"}`} role="status">
          <h2>Résultat</h2>
          <p>
            <b>{result.added}</b> ligne{result.added > 1 ? "s" : ""} importée{result.added > 1 ? "s" : ""}
            {result.skipped ? ` · ${result.skipped} déjà présente${result.skipped > 1 ? "s" : ""}, ignorée${result.skipped > 1 ? "s" : ""}` : ""}
            {result.errors.length ? ` · ${result.errors.length} en erreur` : ""}.
          </p>
          {result.errors.length > 0 && (
            <>
              <p className="meta">Corrigez ces lignes dans votre fichier puis réimportez-le : les lignes déjà importées ne seront pas doublées.</p>
              <ul className="meta" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                {result.errors.slice(0, 50).map((e, i) => (
                  <li key={i}>Ligne {e.line} : {e.msg}</li>
                ))}
              </ul>
              {result.errors.length > 50 && <p className="meta">… et {result.errors.length - 50} autres.</p>}
            </>
          )}
        </section>
      )}
    </>
  );
}
