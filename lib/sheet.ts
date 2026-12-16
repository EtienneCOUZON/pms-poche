/**
 * Lecture d'un fichier Excel (.xlsx) ou CSV dans le navigateur, sans bibliothèque :
 * un .xlsx est une archive zip de fichiers XML, décompressée avec DecompressionStream.
 */

export type Sheet = { name: string; headers: string[]; rows: { line: number; cells: string[] }[] };

const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);

/** Fichiers d'une archive zip : nom → contenu décompressé (texte) */
async function unzip(buf: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const d = new DataView(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (u32(d, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip");
  const count = u16(d, eocd + 10);
  let p = u32(d, eocd + 16);
  const out = new Map<string, string>();
  const dec = new TextDecoder("utf-8");
  for (let n = 0; n < count; n++) {
    if (u32(d, p) !== 0x02014b50) break;
    const method = u16(d, p + 10);
    const size = u32(d, p + 20);
    const nameLen = u16(d, p + 28);
    const extraLen = u16(d, p + 30);
    const commentLen = u16(d, p + 32);
    const local = u32(d, p + 42);
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted(name)) continue;
    const start = local + 30 + u16(d, local + 26) + u16(d, local + 28);
    const raw = new Uint8Array(buf, start, size);
    let bytes: Uint8Array;
    if (method === 0) bytes = raw;
    else if (method === 8) {
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    out.set(name, dec.decode(bytes));
  }
  return out;
}

const xml = (s: string) => new DOMParser().parseFromString(s, "application/xml");
const tags = (el: Document | Element, name: string) => Array.from(el.getElementsByTagNameNS("*", name));
const textOf = (el: Element) => tags(el, "t").map((t) => t.textContent ?? "").join("");

/** "B12" → 1 (colonne) */
function colIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Numéro de série Excel → "jj/mm/aaaa", "jj/mm/aaaa hh:mm" ou "hh:mm" */
export function serialToText(v: number): string {
  const days = Math.floor(v);
  const mins = Math.round((v - days) * 1440);
  const time = `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
  if (days === 0) return time;
  const dt = new Date(Date.UTC(1899, 11, 30 + days));
  const date = `${pad(dt.getUTCDate())}/${pad(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()}`;
  return mins ? `${date} ${time}` : date;
}

/** Styles de cellule qui affichent une date ou une heure */
function dateStyles(stylesXml: string | undefined): Set<number> {
  const out = new Set<number>();
  if (!stylesXml) return out;
  const doc = xml(stylesXml);
  const custom = new Map<number, string>();
  for (const f of tags(doc, "numFmt")) custom.set(Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") ?? "");
  const isDate = (id: number) => {
    if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return true;
    const code = (custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    return /[dmyhs]/i.test(code) && !/^[#0.,%\s]*$/.test(code);
  };
  const xfs = tags(doc, "cellXfs")[0];
  if (!xfs) return out;
  tags(xfs, "xf").forEach((xf, i) => {
    if (isDate(Number(xf.getAttribute("numFmtId") ?? 0))) out.add(i);
  });
  return out;
}

/** Lignes du tableau → en-têtes (première ligne d'au moins 2 cases remplies) et lignes de données */
function toSheet(name: string, grid: string[][]): Sheet {
  const h = grid.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
  if (h < 0) return { name, headers: [], rows: [] };
  const headers = grid[h].map((c) => c.trim());
  const width = Math.max(headers.length, ...grid.slice(h + 1).map((r) => r.length));
  while (headers.length < width) headers.push("");
  const rows = grid
    .map((cells, i) => ({ line: i + 1, cells: cells.map((c) => c.trim()) }))
    .slice(h + 1)
    .filter((r) => r.cells.some(Boolean));
  return { name, headers, rows };
}

async function readXlsx(buf: ArrayBuffer): Promise<Sheet[]> {
  const files = await unzip(buf, (n) => n.startsWith("xl/") && n.endsWith(".xml") || n.endsWith(".rels"));
  const wb = files.get("xl/workbook.xml");
  if (!wb) throw new Error("xlsx");
  const rels = new Map<string, string>();
  const relXml = files.get("xl/_rels/workbook.xml.rels");
  if (relXml) {
    for (const r of tags(xml(relXml), "Relationship")) {
      const t = r.getAttribute("Target") ?? "";
      rels.set(r.getAttribute("Id") ?? "", t.startsWith("/") ? t.slice(1) : `xl/${t}`);
    }
  }
  const shared = files.has("xl/sharedStrings.xml") ? tags(xml(files.get("xl/sharedStrings.xml")!), "si").map(textOf) : [];
  const dates = dateStyles(files.get("xl/styles.xml"));
  const sheets: Sheet[] = [];
  for (const s of tags(xml(wb), "sheet")) {
    const rid = s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? s.getAttribute("r:id") ?? "";
    const path = rels.get(rid);
    const content = path ? files.get(path) : undefined;
    if (!content) continue;
    const grid: string[][] = [];
    for (const row of tags(xml(content), "row")) {
      const r = Number(row.getAttribute("r")) - 1;
      const cells: string[] = [];
      for (const c of tags(row, "c")) {
        const ref = c.getAttribute("r");
        const i = ref ? colIndex(ref) : cells.length;
        const t = c.getAttribute("t");
        const v = tags(c, "v")[0]?.textContent ?? "";
        let val = "";
        if (t === "s") val = shared[Number(v)] ?? "";
        else if (t === "inlineStr") val = textOf(c);
        else if (t === "b") val = v === "1" ? "oui" : "non";
        else if (t === "str" || t === "e") val = v;
        else if (v !== "" && dates.has(Number(c.getAttribute("s") ?? -1))) val = serialToText(Number(v));
        else val = v;
        while (cells.length < i) cells.push("");
        cells[i] = val;
      }
      grid[r >= 0 ? r : grid.length] = cells;
    }
    for (let i = 0; i < grid.length; i++) grid[i] ??= [];
    sheets.push(toSheet(s.getAttribute("name") ?? `Feuille ${sheets.length + 1}`, grid));
  }
  return sheets;
}

/** CSV : séparateur ; , ou tabulation (le plus fréquent sur la première ligne), guillemets gérés */
function readCsv(text: string): Sheet[] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].map((s) => ({ s, n: first.split(s).length })).sort((a, b) => b.n - a.n)[0].s;
  const grid: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      grid.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    grid.push(row);
  }
  return [toSheet("CSV", grid)];
}

/** Feuilles d'un fichier .xlsx ou .csv. Erreur lisible si le format n'est pas pris en charge. */
export async function readSheets(file: File): Promise<Sheet[]> {
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder("windows-1252").decode(buf); // CSV enregistré par Excel sous Windows
    }
    return readCsv(text.replace(/^﻿/, ""));
  }
  if (name.endsWith(".xls") && !name.endsWith(".xlsx")) {
    throw new Error("Ancien format Excel (.xls) : ouvrez le fichier dans Excel et enregistrez-le en .xlsx ou en .csv.");
  }
  try {
    return await readXlsx(buf);
  } catch {
    throw new Error("Fichier illisible : choisissez un fichier Excel (.xlsx) ou CSV.");
  }
}
