import Link from "next/link";
import Tabs from "@/components/Tabs";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href="/" className="logo">
            <span className="m">E</span>
            <span className="t">
              ECLA <span>Études</span>
              <small>{s.farm}</small>
            </span>
          </Link>
          <Link href="/atelier" className="top-link">Mon atelier</Link>
        </div>
      </header>
      <main className="wrap">{children}</main>
      <Tabs />
    </>
  );
}
