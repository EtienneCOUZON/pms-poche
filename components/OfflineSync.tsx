"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Mode hors ligne (comme l'appli terrain Susi) :
 * - sans réseau, les formulaires de relevés marqués data-offline (température, nettoyage, contrôles visuels)
 *   sont gardés sur le téléphone, avec l'heure de la saisie ;
 * - au retour du réseau, ils partent tout seuls vers /api/hors-ligne (sans doublon, même en cas de renvoi) ;
 * - les autres saisies sont bloquées avec un message clair, plutôt que d'échouer en silence ;
 * - les pages déjà ouvertes restent consultables (service worker) ; le cache est vidé à la déconnexion.
 */

const KEY = "pms_offline_queue_v1";
export const PAGES_CACHE = "pms-pages-v2";
const WARM = ["/", "/releves", "/historique"];

type Item = { id: string; uid: number; kind: string; row: string; label: string; fields: Record<string, string | string[]>; at: number };

const read = (): Item[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
const write = (q: Item[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(q));
  } catch {}
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

export default function OfflineSync({ uid }: { uid: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  const syncing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mine = useCallback(() => read().filter((i) => i.uid === uid), [uid]);
  const say = useCallback((t: string, err = false) => {
    setToast({ t, err });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  /** Pastille « noté hors ligne » sur les lignes concernées de la page affichée */
  const mark = useCallback(() => {
    const rows = new Set(mine().map((i) => i.row));
    document.querySelectorAll<HTMLElement>(".rl[data-row]").forEach((el) => el.classList.toggle("queued", rows.has(el.dataset.row || "")));
    setPending(mine().length);
  }, [mine]);

  const sync = useCallback(async () => {
    const items = mine();
    if (syncing.current || !navigator.onLine || items.length === 0) return;
    syncing.current = true;
    try {
      const res = await fetch("/api/hors-ligne", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: items.map(({ id, kind, fields, at }) => ({ id, kind, fields, at })) }),
      });
      if (res.status === 401) return say("Session expirée : reconnectez-vous pour envoyer vos relevés notés hors ligne.", true);
      if (!res.ok) return;
      const { results } = (await res.json()) as { results: { id: string; ok: boolean; msg: string }[] };
      const handled = new Set(results.map((r) => r.id));
      write(read().filter((i) => !handled.has(i.id)));
      const sent = results.filter((r) => r.ok).length;
      const failed = results.filter((r) => !r.ok);
      say(
        failed.length
          ? `${plural(sent, "relevé")} envoyé${sent > 1 ? "s" : ""}. Refusé : ${failed.map((f) => f.msg).join(" ")}`
          : `${plural(sent, "relevé")} noté${sent > 1 ? "s" : ""} hors ligne ${sent > 1 ? "ont été envoyés" : "a été envoyé"}.`,
        failed.length > 0,
      );
      router.refresh();
    } catch {
      // réseau encore instable : nouvel essai plus tard
    } finally {
      syncing.current = false;
      mark();
    }
  }, [mine, mark, router, say]);

  // Réseau, envoi automatique, et capture des formulaires
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => {
      setOnline(true);
      sync();
    };
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    const every = setInterval(sync, 30000);
    sync();

    const onSubmit = (e: SubmitEvent) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;

      // Déconnexion : prévenir s'il reste des relevés à envoyer, puis vider le cache des pages (données privées)
      if (form.dataset.logout) {
        const n = mine().length;
        if (n && !confirm(`${plural(n, "relevé")} noté${n > 1 ? "s" : ""} hors ligne ne ${n > 1 ? "sont" : "est"} pas encore envoyé${n > 1 ? "s" : ""}. Se déconnecter quand même ? Ils seront perdus.`)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        write(read().filter((i) => i.uid !== uid));
        if ("caches" in window) caches.delete(PAGES_CACHE).catch(() => {});
        return;
      }

      if (navigator.onLine) return;
      // Hors ligne : on prend la main avant React (phase de capture), la saisie ne part pas vers le serveur
      e.preventDefault();
      e.stopImmediatePropagation();
      const kind = form.dataset.offline;
      if (!kind) {
        say("Pas de réseau : cette saisie demande une connexion. Les températures, nettoyages et contrôles visuels, eux, se notent hors ligne.", true);
        return;
      }
      const fields: Record<string, string | string[]> = {};
      new FormData(form).forEach((v, k) => {
        if (k === "back" || k.startsWith("$ACTION") || typeof v !== "string") return;
        const prev = fields[k];
        fields[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v];
      });
      const row = form.dataset.row || "";
      const label = form.closest(".rl")?.querySelector(".tx > b")?.textContent || "Relevé";
      write([...read(), { id: uuid(), uid, kind, row, label, fields, at: Date.now() }]);
      form.reset();
      form.closest("details.rl")?.removeAttribute("open");
      mark();
      say(`${label} : noté sur ce téléphone. Envoi automatique dès le retour du réseau.`);
    };
    window.addEventListener("submit", onSubmit, true);

    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      window.removeEventListener("submit", onSubmit, true);
      clearInterval(every);
    };
  }, [uid, mine, mark, say, sync]);

  // À chaque page : pastilles des relevés en attente
  useEffect(() => {
    mark();
  }, [pathname, mark]);

  // Une fois par session, garder au chaud les pages utiles sans réseau (et leurs fichiers)
  useEffect(() => {
    if (!navigator.onLine || !navigator.serviceWorker?.controller || !("caches" in window) || sessionStorage.getItem("pms_warm")) return;
    sessionStorage.setItem("pms_warm", "1");
    (async () => {
      const c = await caches.open(PAGES_CACHE);
      for (const u of WARM) {
        const r = await fetch(u, { credentials: "same-origin" }).catch(() => null);
        if (!r || !r.ok || r.redirected) continue;
        const html = await r.clone().text();
        await c.put(u, r);
        // Scripts et styles de la page : mis en cache au passage par le service worker
        const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]);
        await Promise.all([...new Set(assets)].map((a) => fetch(a).catch(() => null)));
      }
    })().catch(() => {});
  }, []);

  return (
    <>
      {(!online || pending > 0) && (
        <div className={online ? "netbar wait no-print" : "netbar no-print"} role="status">
          <span className="in">
            <span className="led" aria-hidden="true" />
            {online ? (
              <>
                <span>{plural(pending, "relevé")} en attente d&apos;envoi</span>
                <button type="button" onClick={sync}>Envoyer</button>
              </>
            ) : (
              <span>
                <b>Hors ligne.</b> Vos relevés sont gardés sur ce téléphone{pending > 0 ? ` (${pending} en attente)` : ""}.
              </span>
            )}
          </span>
        </div>
      )}
      {toast && (
        <div className={toast.err ? "toast err no-print" : "toast no-print"} role="status" onClick={() => setToast(null)}>
          {toast.t}
        </div>
      )}
    </>
  );
}
