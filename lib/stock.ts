import { all, one } from "@/lib/db";
import { MOVE_KINDS } from "@/lib/ref";

export type Bilan = {
  made: number;
  moves: { kind: string; label: string; qty: number }[];
  pro: number;
  theoretical: number;
  inventory: { qty: number; at: string } | null;
  gap: number | null;
};

/** Bilan d'un lot : fabriqué − mouvements − ventes pro = stock théorique ; dernier inventaire = écart */
export async function lotBilan(uid: number, batchId: number): Promise<Bilan> {
  const b = await one<{ qty_made: number | null }>("SELECT qty_made FROM batches WHERE id = ? AND user_id = ?", [batchId, uid]);
  const made = Number(b?.qty_made ?? 0);
  const rows = await all<{ kind: string; qty: number; last: string }>(
    `SELECT kind, SUM(quantity) AS qty, MAX(created_at) AS last FROM stock_moves
     WHERE batch_id = ? AND user_id = ? AND cancelled_at IS NULL GROUP BY kind`,
    [batchId, uid],
  );
  const pro = await one<{ n: number | null }>(
    "SELECT SUM(qty_num) AS n FROM sales WHERE batch_id = ? AND user_id = ? AND cancelled_at IS NULL",
    [batchId, uid],
  );
  const moves = rows
    .filter((r) => MOVE_KINDS[r.kind]?.sign === -1)
    .map((r) => ({ kind: r.kind, label: MOVE_KINDS[r.kind].label, qty: Number(r.qty) }));
  const out = moves.reduce((a, m) => a + m.qty, 0) + Number(pro?.n ?? 0);
  const inv = await one<{ quantity: number; created_at: string }>(
    "SELECT quantity, created_at FROM stock_moves WHERE batch_id = ? AND user_id = ? AND kind = 'inventaire' AND cancelled_at IS NULL ORDER BY id DESC LIMIT 1",
    [batchId, uid],
  );
  const theoretical = made - out;
  return {
    made,
    moves,
    pro: Number(pro?.n ?? 0),
    theoretical,
    inventory: inv ? { qty: Number(inv.quantity), at: inv.created_at } : null,
    gap: inv ? Number(inv.quantity) - theoretical : null,
  };
}

export type LotStock = { id: number; code: string; name: string; dlc: string; made_on: string; qty_made: number | null; blocked: number; sold_out: number; stock: number | null };

/** Lots avec leur stock théorique (null si la quantité fabriquée n'a pas été chiffrée), du plus ancien au plus récent */
export async function lotsWithStock(uid: number): Promise<LotStock[]> {
  return all<LotStock>(
    `SELECT b.id, b.code, r.name, b.dlc, b.made_on, b.qty_made, b.blocked, b.sold_out,
       CASE WHEN b.qty_made IS NULL THEN NULL ELSE b.qty_made
         - COALESCE((SELECT SUM(m.quantity) FROM stock_moves m WHERE m.batch_id = b.id AND m.cancelled_at IS NULL AND m.kind != 'inventaire'), 0)
         - COALESCE((SELECT SUM(s.qty_num) FROM sales s WHERE s.batch_id = b.id AND s.cancelled_at IS NULL), 0) END AS stock
     FROM batches b JOIN recipes r ON r.id = b.recipe_id
     WHERE b.user_id = ? AND b.cancelled_at IS NULL ORDER BY b.made_on ASC, b.id ASC`,
    [uid],
  );
}
