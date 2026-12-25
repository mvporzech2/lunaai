// Powiadomienia web push: najwyżej jedno dziennie na osobę, wieczorem.
import { createHash, timingSafeEqual } from "node:crypto";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";
import type { Request, Router } from "express";
import { z } from "zod";
import { collection, countMessage, type User } from "./db.ts";
import { cardsFor } from "./life.ts";
import { APP_URL } from "./config.ts";
import type { Card } from "../shared/life.ts";

type Setting = { _id: string; publicKey?: string; privateKey?: string; at?: Date };
type Sub = { _id: string; user_id: string; endpoint: string; keys: { p256dh: string; auth: string } };
const settings = () => collection<Setting>("settings"), subs = () => collection<Sub>("push"), users = () => collection<User>("users");

let vapid: Promise<{ publicKey: string; privateKey: string }> | undefined;
/** Klucze powstają raz i zostają w bazie, więc nie trzeba niczego wpisywać w ustawieniach. */
const keys = () => (vapid ??= (async () => {
  const fresh = generateVAPIDKeys();
  await settings().updateOne({ _id: "vapid" }, { $setOnInsert: fresh }, { upsert: true });
  const s = (await settings().findOne({ _id: "vapid" }))!;
  return { publicKey: s.publicKey!, privateKey: s.privateKey! };
})().catch((e) => { vapid = undefined; throw e; }));

// Serwer wysyła żądania pod adres z przeglądarki, więc wpuszczamy tylko znane usługi powiadomień.
const HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const SubBody = z.object({
  endpoint: z.url().max(1000).refine((u) => { const { protocol, hostname, port } = new URL(u); return protocol === "https:" && !port && HOSTS.test(hostname); }),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
const idOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

type Note = { title: string; body: string; url: string };
async function send(sub: Sub, note: Note) {
  try {
    await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(note), {
      vapidDetails: { subject: APP_URL.startsWith("https://") ? APP_URL : "https://www.lunaapp.pl", ...await keys() }, TTL: 6 * 3600, timeout: 10_000,
    });
    return true;
  } catch (e) {
    // 404 i 410: przeglądarka wypisała się z powiadomień.
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) await subs().deleteOne({ _id: sub._id });
    else console.error("Powiadomienie:", e instanceof WebPushError ? e.statusCode : e instanceof Error ? e.name : "błąd");
    return false;
  }
}

/** Pojedyncza wiadomość na wszystkie urządzenia tej osoby. */
export async function notify(uid: string, note: Note) {
  for (const s of await subs().find({ user_id: uid }).toArray()) await send(s, note);
}
/** Domyślnie powiadomienie nie zdradza treści, bo widać je na zablokowanym ekranie. */
export function noteFor(cards: Card[], sunday: boolean, details: boolean): Note | null {
  const order: Card["kind"][] = ["year", "letter", "plan", "task", "ask", "date", "period"];
  const card = [...cards].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
  if (!card && !sunday) return null;
  const url = card ? (card.kind === "period" ? "/#zdrowie" : card.kind === "date" ? "/#informacje" : card.kind === "letter" ? "/#listy" : card.kind === "year" ? "/#rok" : card.kind === "task" ? "/#plany" : "/#rozmowa") : "/#dziennik";
  const text = card ? card.text : "Twój tydzień w pigułce już czeka.";
  if (card?.kind === "year") return { title: "Luna", body: "Twój rok z Luną jest gotowy. Zobacz, jaki był.", url };
  return { title: "Luna", body: details ? text : card ? "Mam dla Ciebie krótką wiadomość." : "Twój tydzień w pigułce już czeka.", url };
}

const warsaw = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { today: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};
/** Wysyła wieczorne powiadomienia. Można wołać często: każda osoba dostanie najwyżej jedno dziennie. */
export async function sendReminders(clock = warsaw()): Promise<number> {
  if (clock.hour < 16 || clock.hour > 20) return 0;
  const { today } = clock, sunday = new Date(today).getUTCDay() === 0;
  const ids = await subs().distinct("user_id");
  let sent = 0;
  const one = async (id: string) => {
    const user = await users().findOneAndUpdate({ _id: id, consent_at: { $ne: null }, reminded_on: { $ne: today },
      $nor: [{ "blocked.at": { $exists: true }, "blocked.until": null }, { "blocked.until": { $gt: new Date() } }] }, { $set: { reminded_on: today } });
    if (!user) return;
    const note = noteFor((await cardsFor(user, today)).filter((c) => !("day" in c) || c.day === today), sunday, !!user.push_details);
    if (!note) return;
    for (const s of await subs().find({ user_id: id }).toArray()) if (await send(s, note)) sent++;
  };
  for (let i = 0; i < ids.length; i += 10) await Promise.allSettled(ids.slice(i, i + 10).map(one));
  return sent;
}

/** Z ustawionym CRON_SECRET zadania w tle uruchamia tylko Vercel i sam serwer. */
export function cronAllowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const given = Buffer.from(req.get("authorization") ?? ""), wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
/** Vercel woła tę trasę raz dziennie (vercel.json). Bez logowania, dlatego nic nie zdradza i nie działa częściej niż co 10 minut. */
export function cronRoute(r: Router) {
  r.get("/cron", async (req, res) => {
    if (!cronAllowed(req)) { res.status(401).json({ error: "Brak dostępu." }); return; }
    await settings().updateOne({ _id: "cron" }, { $setOnInsert: { at: new Date(0) } }, { upsert: true });
    const turn = await settings().updateOne({ _id: "cron", at: { $lt: new Date(Date.now() - 600_000) } }, { $set: { at: new Date() } });
    if (turn.modifiedCount) await sendReminders();
    res.json({ ok: true });
  });
}
export function pushRoutes(r: Router) {
  r.get("/push/key", async (_req, res) => { res.json({ key: (await keys()).publicKey }); });
  r.put("/push", async (req, res) => {
    const p = SubBody.safeParse(req.body);
    if (!p.success) { res.status(400).json({ error: "Ta przeglądarka nie obsługuje powiadomień." }); return; }
    const uid = req.user._id;
    if (!await countMessage(`${uid}:push`, 20, uid)) { res.status(429).json({ error: "Dziś powiadomienia były już włączane wiele razy. Wróć jutro." }); return; }
    const _id = idOf(p.data.endpoint);
    // Dwadzieścia urządzeń wystarczy każdemu. Przy kolejnym odpada najstarsze.
    const old = await subs().find({ user_id: uid, _id: { $ne: _id } }, { projection: { _id: 1 } }).sort({ $natural: 1 }).toArray();
    if (old.length >= 20) await subs().deleteMany({ _id: { $in: old.slice(0, old.length - 19).map((s) => s._id) } });
    await subs().updateOne({ _id }, { $set: { user_id: req.user._id, ...p.data } }, { upsert: true });
    const sub = (await subs().findOne({ _id }))!;
    const ok = await send(sub, { title: "Luna", body: "Powiadomienia działają. Będę pisać najwyżej raz dziennie i wtedy, gdy skończę Twój kurs.", url: "/#rozmowa" });
    if (!ok) { await subs().deleteOne({ _id }); res.status(502).json({ error: "Usługa powiadomień nie odpowiada. Spróbuj ponownie za chwilę." }); return; }
    res.json({ ok: true });
  });
  r.delete("/push", async (req, res) => {
    if (typeof req.body?.endpoint === "string") await subs().deleteOne({ _id: idOf(req.body.endpoint), user_id: req.user._id });
    res.json({ ok: true });
  });
  r.put("/push/details", async (req, res) => {
    await users().updateOne({ _id: req.user._id }, { $set: { push_details: req.body?.on === true } });
    res.json({ ok: true });
  });
}
