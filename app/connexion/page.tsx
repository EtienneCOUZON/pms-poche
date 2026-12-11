import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { login, register } from "@/app/actions/compte";
import { Flash } from "@/components/ui";

export default async function Connexion({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string; creer?: string }> }) {
  if (await getSession()) redirect("/");
  const m = await searchParams;
  return (
    <main className="auth">
      <div className="logo" style={{ marginBottom: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" width={34} height={39} className="m" />
        <span className="t">
          Mon PMS <span>(Ecla Études)</span>
          <small>Transformation à la ferme</small>
        </span>
      </div>

      <section className="panel">
        <span className="pill">Sur votre téléphone</span>
        <h1 style={{ fontSize: 30 }}>Votre PMS dans la poche, pas dans un classeur.</h1>
        <p>Réceptions, fabrications, lots, relevés, étiquettes et registre de contrôle au même endroit.</p>
      </section>

      <Flash ok={m.ok} erreur={m.erreur} />

      {/* Une seule chose à la fois : la connexion, ou l'inscription (?creer=1) */}
      {m.creer ? (
        <>
          <section className="card" id="creer">
            <h2>Créer mon compte</h2>
            <form action={register}>
              <label htmlFor="r-farm">Nom de la ferme ou de l&apos;atelier</label>
              <input id="r-farm" name="farm" placeholder="ex. Ferme des Tilleuls" required />
              <label htmlFor="r-email">E-mail</label>
              <input id="r-email" name="email" type="email" autoComplete="email" required />
              <label htmlFor="r-phone">Téléphone</label>
              <input id="r-phone" name="phone" type="tel" autoComplete="tel" placeholder="ex. 06 12 34 56 78" required />
              <label htmlFor="r-pass">Mot de passe (8 caractères minimum)</label>
              <input id="r-pass" name="password" type="password" autoComplete="new-password" minLength={8} required />
              <label className="check">
                <input type="checkbox" name="cgu" required />
                <span>
                  J&apos;accepte les <Link href="/cgu" target="_blank">conditions générales d&apos;utilisation</Link>, la{" "}
                  <Link href="/confidentialite" target="_blank">politique de confidentialité</Link> et de recevoir la newsletter
                  (normes, contrôles DDPP, astuces PMS). Désinscription en un clic, à tout moment.
                </span>
              </label>
              <button className="btn" type="submit">Créer mon compte gratuit</button>
            </form>
          </section>
          <p className="switch">
            Déjà un compte ? <Link href="/connexion">Connectez-vous</Link>
          </p>
        </>
      ) : (
        <>
          <section className="card">
            <h2>Se connecter</h2>
            <form action={login}>
              <label htmlFor="l-email">E-mail</label>
              <input id="l-email" name="email" type="email" autoComplete="email" required />
              <label htmlFor="l-pass">Mot de passe</label>
              <input id="l-pass" name="password" type="password" autoComplete="current-password" required />
              <button className="btn" type="submit">Se connecter</button>
            </form>
            <p className="hint"><Link href="/mot-de-passe-oublie">Mot de passe oublié ?</Link></p>
          </section>
          <p className="switch">
            Pas encore de compte ? <Link href="/connexion?creer=1">Inscrivez-vous</Link>
          </p>
        </>
      )}
      <p className="foot-note">
        <Link href="/cgu">CGU</Link> · <Link href="/confidentialite">Confidentialité</Link> · ECLA Études
      </p>
    </main>
  );
}
