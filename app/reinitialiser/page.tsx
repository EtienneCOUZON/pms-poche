import Link from "next/link";
import { resetPassword } from "@/app/actions/compte";
import { Flash } from "@/components/ui";

export const metadata = { title: "Nouveau mot de passe – Mon PMS (Ecla Études)" };

export default async function Reinitialiser({ searchParams }: { searchParams: Promise<{ token?: string; erreur?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="auth">
      <Link href="/connexion" className="back-link">← Connexion</Link>
      <h1>Nouveau mot de passe</h1>
      <Flash erreur={sp.erreur} />
      {sp.token ? (
        <section className="card">
          <form action={resetPassword}>
            <input type="hidden" name="token" value={sp.token} />
            <label htmlFor="password">Nouveau mot de passe (8 caractères minimum)</label>
            <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            <button className="btn" type="submit">Enregistrer</button>
          </form>
        </section>
      ) : (
        <p className="sub">Lien incomplet. <Link href="/mot-de-passe-oublie">Demander un nouveau lien</Link></p>
      )}
    </main>
  );
}
