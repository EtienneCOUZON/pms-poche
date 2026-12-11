import Link from "next/link";
import { redirect } from "next/navigation";
import Tabs from "@/components/Tabs";
import AtelierBanner from "@/components/AtelierBanner";
import OfflineSync from "@/components/OfflineSync";
import { requireUser } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { openNcCount } from "@/lib/tasks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const [profile, openNC] = await Promise.all([getProfile(s.uid), openNcCount(s.uid)]);
  // Nouveau compte : les trois questions de démarrage préparent le plan
  if (!profile.onboarded) redirect("/demarrage");
  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href="/" className="logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={34} height={39} className="m" />
            <span className="t">
              Mon PMS <span>(Ecla Études)</span>
              <small>{s.farm}</small>
            </span>
          </Link>
          <Link href="/menu" className="top-link" aria-label="Menu et compte">Menu</Link>
        </div>
      </header>
      {!profile.address && <AtelierBanner />}
      <OfflineSync uid={s.uid} />
      <main className="wrap">{children}</main>
      <Tabs openNC={openNC} />
    </>
  );
}
