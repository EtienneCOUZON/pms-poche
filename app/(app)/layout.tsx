import Link from "next/link";
import { redirect } from "next/navigation";
import Tabs from "@/components/Tabs";
import AtelierBanner from "@/components/AtelierBanner";
import NcBanner from "@/components/NcBanner";
import { one } from "@/lib/db";
import OfflineSync from "@/components/OfflineSync";
import { isAdmin, requireUser } from "@/lib/auth";
import MenuDrawer from "@/components/MenuDrawer";
import MenuContent from "@/components/MenuContent";
import { getProfile } from "@/lib/profile";
import { openNcCount } from "@/lib/tasks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const [profile, openNC, lastNC, admin] = await Promise.all([
    getProfile(s.uid),
    openNcCount(s.uid),
    one<{ id: number; description: string }>("SELECT id, description FROM nonconformities WHERE user_id = ? AND closed_at IS NULL ORDER BY id DESC LIMIT 1", [s.uid]),
    isAdmin(s),
  ]);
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
          <div className="top-actions">
            {admin && <Link href="/admin" className="adminbtn">Admin</Link>}
            <MenuDrawer farm={s.farm}>
              <MenuContent />
            </MenuDrawer>
          </div>
        </div>
      </header>
      <NcBanner count={openNC} first={lastNC ? { id: Number(lastNC.id), description: String(lastNC.description) } : null} />
      {!profile.address && <AtelierBanner />}
      <OfflineSync uid={s.uid} />
      <main className="wrap">{children}</main>
      <Tabs openNC={openNC} />
    </>
  );
}
