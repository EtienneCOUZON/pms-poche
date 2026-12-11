import Link from "next/link";
import { requestReset } from "@/app/actions/compte";
import { Flash, type Msg } from "@/components/ui";

export const metadata = { title: "Mot de passe oublié – Mon PMS (Ecla Études)" };

export default async function MotDePasseOublie({ searchParams }: { searchParams: Msg }) {
  const m = await searchParams;
  return (
    <main className="auth">
      <Link href="/connexion" className="back-link">← Connexion</Link>
      <h1>Mot de passe oublié</h1>
      <p className="sub">Indiquez l&apos;e-mail de votre compte : nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
      <Flash {...m} />
      <section className="card">
        <form action={requestReset}>
          <label htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <button className="btn" type="submit">Recevoir le lien</button>
        </form>
      </section>
      <p className="foot-note">Pas d&apos;e-mail reçu ? Écrivez à contact@ecla-etudes.com.</p>
    </main>
  );
}
