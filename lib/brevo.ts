// Ajoute (ou met à jour) un inscrit dans la liste Brevo des utilisateurs de l'appli.
// Ne bloque jamais l'inscription : sans clé, ou si Brevo ne répond pas, on passe.
export async function addToBrevo(c: { email: string; farm: string; phone: string; date: string }) {
  const key = process.env.BREVO_API_KEY;
  const list = Number(process.env.BREVO_LIST_ID || 6);
  if (!key) return;
  try {
    const res = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        email: c.email,
        listIds: [list],
        updateEnabled: true,
        attributes: { COMPANY_NAME: c.farm, PHONE: c.phone, REGISTRATION_DATE: c.date.slice(0, 10) },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Brevo :", res.status, await res.text());
  } catch (e) {
    console.error("Brevo injoignable :", e);
  }
}
