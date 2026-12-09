import { run } from "@/lib/db";
import { nowStamp } from "@/lib/dates";

/** Ouvre une non-conformité (appelé automatiquement par les saisies hors limites). */
export async function openNC(o: {
  uid: number;
  source: string;
  description: string;
  batchCodes?: string;
  action?: string;
  author?: string;
}) {
  await run(
    `INSERT INTO nonconformities (user_id, source, description, batch_codes, action, author, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [o.uid, o.source, o.description, o.batchCodes ?? "", o.action ?? "", o.author ?? "", nowStamp()],
  );
}
