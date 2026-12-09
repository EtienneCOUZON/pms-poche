import nodemailer, { type Transporter } from "nodemailer";

// Envoi des e-mails de l'application depuis contact@ecla-etudes.com (SMTP Infomaniak).
// Variables : SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM.
// Sans configuration SMTP, l'e-mail n'est pas envoyé : il est seulement écrit dans les journaux (pratique en local).

let transport: Transporter | null = null;

function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

const FROM = () => process.env.MAIL_FROM || `ECLA Études <${process.env.SMTP_USER || "contact@ecla-etudes.com"}>`;

/** Gabarit simple aux couleurs d'ECLA Études */
function layout(title: string, body: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f8f7;font-family:Arial,Helvetica,sans-serif;color:#121614">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="font-weight:700;font-size:18px;margin-bottom:16px"><span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;background:#16613f;color:#fff;border-radius:8px;margin-right:8px">E</span>ECLA <span style="color:#16613f">Études</span></div>
  <div style="background:#fff;border:1px solid #dde3df;border-radius:16px;padding:22px">
    <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
    ${body}
  </div>
  <p style="font-size:12px;color:#5d6762;margin-top:16px">ECLA Études · Mon PMS · contact@ecla-etudes.com</p>
</div></body></html>`;
}

/** Échappe un texte saisi par l'utilisateur avant de l'insérer dans un e-mail */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function button(href: string, label: string) {
  return `<p style="margin:20px 0"><a href="${href}" style="display:inline-block;background:#16613f;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">${label}</a></p>`;
}

export async function sendMail(to: string, subject: string, title: string, bodyHtml: string, text: string) {
  const t = getTransport();
  if (!t) {
    console.log(`[mail non envoyé : SMTP non configuré] À ${to} – ${subject}\n${text}`);
    return false;
  }
  try {
    await t.sendMail({ from: FROM(), to, subject, html: layout(title, bodyHtml), text });
    return true;
  } catch (e) {
    console.error("[mail] échec d'envoi", e);
    return false;
  }
}
