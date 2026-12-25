// Maile wysyłane przez Resend (https://resend.com). Bez klucza, poza produkcją, link trafia do konsoli serwera.
import { APP_URL, PROD } from "./config.ts";

export class MailError extends Error {}
type Mail = { to: string; subject: string; html: string; text: string };

export async function sendMail(mail: Mail) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM || "Luna <onboarding@resend.dev>";
  if (!key) {
    if (PROD) throw new MailError("Wysyłka maili nie jest jeszcze skonfigurowana. Spróbuj później.");
    console.log(`\n[mail, tylko lokalnie] Do: ${mail.to}\nTemat: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) {
    // Treść odpowiedzi może zawierać adres odbiorcy, więc do logów trafia sam numer błędu.
    console.error("Resend:", res?.status ?? "brak połączenia");
    throw new MailError("Nie udało się wysłać maila. Spróbuj ponownie za chwilę.");
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Szablon w kolorach Luny. Same tabele i style w atrybutach, bo tak czytają maile Gmail i Outlook.
 * Ciemny motyw programu pocztowego może przyciemnić tło: kolory są dobrane tak, żeby dalej był kontrast.
 */
export function lunaMail({ title, intro, button, link, after, footer }: { title: string; intro: string[]; button: string; link: string; after: string[]; footer: string }) {
  const font = "'Onest', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", display = "'Unbounded', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const p = (t: string, color = "#5c6788") => `<p style="margin:0 0 14px;font:400 16px/1.6 ${font};color:${color};">${esc(t)}</p>`;
  const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#eaf2fb;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(intro[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eaf2fb;background-image:linear-gradient(170deg,#f3f8ff,#e4f1f8 55%,#fdf0e6);">
<tr><td align="center" style="padding:36px 16px 28px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
  <tr><td align="center" style="padding-bottom:22px;">
    <img src="${APP_URL}/logo-512.png" width="64" height="64" alt="" style="display:block;border:0;border-radius:18px;">
    <div style="margin-top:10px;font:650 20px/1.2 ${display};letter-spacing:-0.5px;color:#1d2a4b;">Luna</div>
  </td></tr>
  <tr><td style="background:#ffffff;border-radius:28px;padding:34px 30px 28px;box-shadow:0 14px 40px -28px rgba(29,42,75,.4);">
    <h1 style="margin:0 0 16px;font:600 22px/1.25 ${display};letter-spacing:-0.4px;color:#1d2a4b;">${esc(title)}</h1>
    ${intro.map((t) => p(t, "#1d2a4b")).join("")}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 24px;"><tr>
      <td style="border-radius:99px;background:#12778a;">
        <a href="${esc(link)}" style="display:inline-block;padding:15px 30px;border-radius:99px;font:600 16px/1 ${font};color:#ffffff;text-decoration:none;">${esc(button)}</a>
      </td></tr></table>
    ${after.map((t) => p(t)).join("")}
    <p style="margin:18px 0 0;font:400 13px/1.5 ${font};color:#5c6788;">Przycisk nie działa? Skopiuj ten adres do przeglądarki:<br><a href="${esc(link)}" style="color:#12778a;word-break:break-all;">${esc(link)}</a></p>
  </td></tr>
  <tr><td style="padding:0;line-height:0;">
    <div style="height:14px;margin:0 22px;border-radius:0 0 22px 22px;background:#8ddad7;opacity:.7;"></div>
  </td></tr>
  <tr><td align="center" style="padding:20px 18px 0;font:400 13px/1.5 ${font};color:#5c6788;">${esc(footer)}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const text = [title, "", ...intro, "", `${button}: ${link}`, "", ...after, "", footer].join("\n");
  return { html, text };
}
