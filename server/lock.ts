// Blokada aplikacji PIN-em, odciskiem palca lub twarzą. Sprawdza ją serwer, więc samo obejście ekranu nic nie daje.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextFunction, Request, Response, Router } from "express";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { z } from "zod";
import { collection, countMessage, type SessionDoc, type User } from "./db.ts";
import { APP_URL } from "./config.ts";
import { lunaMail, MailError, sendMail } from "./mail.ts";

const OPEN_MS = 15 * 60_000;
const LINK_MS = 30 * 60_000;
const RESEND_MS = 60_000, MAILS_DAILY = 10, PASSKEYS_MAX = 10;
const FREE_TRIES = 5;
const derive = promisify(scrypt) as (pin: string, salt: string, size: number) => Promise<Buffer>;
type Passkey = { _id: string; user_id: string; public_key: string; counter: number; transports: string[] };
const users = () => collection<User>("users"), sessions = () => collection<SessionDoc>("sessions"), passkeys = () => collection<Passkey>("passkeys");
const site = new URL(APP_URL);

const Pin = z.object({ pin: z.string().regex(/^\d{4,8}$/, "PIN musi mieć od 4 do 8 cyfr.") });
const openUntil = () => new Date(Date.now() + OPEN_MS);
const unlock = (session: string) => sessions().updateOne({ _id: session }, { $set: { unlocked_until: openUntil() }, $unset: { challenge: "" } });

export async function dropPin(uid: string) {
  await users().updateOne({ _id: uid }, { $unset: { pin: "", pin_reset: "" } });
  await passkeys().deleteMany({ user_id: uid });
}

/** Każda próba najpierw się liczy, a dopiero potem jest sprawdzana, więc równoległe zgadywanie nic nie daje. */
async function tryPin(uid: string, pin: string): Promise<{ ok: boolean; wait: number }> {
  const now = new Date();
  const user = await users().findOneAndUpdate(
    { _id: uid, "pin.hash": { $exists: true }, $or: [{ "pin.until": null }, { "pin.until": { $lte: now } }] },
    [{ $set: {
      "pin.fails": { $add: ["$pin.fails", 1] },
      // Po piątym błędzie przerwa 1 min, potem 2, 4, 8... do godziny.
      "pin.until": { $cond: [{ $gte: ["$pin.fails", FREE_TRIES - 1] }, { $add: [now, { $multiply: [60_000, { $min: [60, { $pow: [2, { $subtract: ["$pin.fails", FREE_TRIES - 1] }] }] }] }] }, null] },
    } }], { returnDocument: "after" });
  if (!user?.pin) {
    const until = (await users().findOne({ _id: uid }))?.pin?.until;
    return { ok: false, wait: Math.max(1, Math.ceil(((until?.getTime() ?? 0) - Date.now()) / 60_000)) };
  }
  const ok = timingSafeEqual(await derive(pin, user.pin.salt, 32), Buffer.from(user.pin.hash, "hex"));
  if (ok) await users().updateOne({ _id: uid }, { $set: { "pin.fails": 0, "pin.until": null, "pin.size": pin.length } });
  return { ok, wait: !ok && user.pin.until ? Math.ceil((user.pin.until.getTime() - Date.now()) / 60_000) : 0 };
}

/** Zmiana i wyłączenie blokady oraz usunięcie konta wymagają obecnego PIN-u: odblokowany telefon w cudzych rękach to za mało. */
export async function pinProblem(u: User, pin: unknown): Promise<[text: string, status: number] | null> {
  if (!u.pin) return null;
  const p = Pin.safeParse({ pin }), { ok, wait } = p.success ? await tryPin(u._id, p.data.pin) : { ok: false, wait: 0 };
  return ok ? null : wait ? [`Za dużo prób. Spróbuj ponownie za ${wait} min.`, 429] : [pin === undefined ? "Wpisz obecny PIN." : "To nie ten PIN.", 400];
}
/** Po zmianie PIN-u pozostałe urządzenia od razu proszą o nowy. */
const lockOthers = (uid: string, but = "") => sessions().updateMany({ user_id: uid, _id: { $ne: but } }, { $unset: { unlocked_until: "", admin_until: "" } });

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const maskEmail = (e: string) => e.replace(/^(.)(.*)(@.*)$/, (_, a: string, b: string, c: string) => a + "•".repeat(Math.min(6, Math.max(2, b.length))) + c);
async function newPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  return { salt, hash: (await derive(pin, salt, 32)).toString("hex"), size: pin.length, fails: 0, until: null };
}

/** Strona z linku w mailu. Działa bez logowania, bo mail można otworzyć na innym urządzeniu. */
export function pinResetRoutes(r: Router) {
  const Token = z.object({ token: z.string().regex(/^[\w-]{40,60}$/) });
  const owner = (token: string) => users().findOne({ "pin_reset.hash": hashToken(token), "pin_reset.until": { $gt: new Date() } });
  const gone = (res: Response) => { res.status(410).json({ error: "Ten link już wygasł albo został użyty. Poproś o nowy na ekranie blokady." }); };
  r.post("/pin-reset/check", async (req, res) => {
    const t = Token.safeParse(req.body), user = t.success ? await owner(t.data.token) : null;
    if (!user) return gone(res);
    res.json({ name: user.name });
  });
  r.post("/pin-reset", async (req, res) => {
    const t = Token.safeParse(req.body), p = Pin.safeParse(req.body);
    if (!t.success) return gone(res);
    if (!p.success) { res.status(400).json({ error: p.error.issues[0].message }); return; }
    // Skrót PIN-u jest celowo wolny, więc nie liczymy go dla zmyślonych linków.
    if (!await owner(t.data.token)) return gone(res);
    // Link działa raz: zużywamy go w tym samym zapisie, który ustawia PIN.
    const done = await users().findOneAndUpdate(
      { "pin_reset.hash": hashToken(t.data.token), "pin_reset.until": { $gt: new Date() } },
      { $set: { pin: await newPin(p.data.pin) }, $unset: { pin_reset: "" } });
    if (!done) return gone(res);
    await lockOthers(done._id);
    res.json({ ok: true });
  });
}

async function newChallenge(req: Request, challenge: string) { await sessions().updateOne({ _id: req.session._id }, { $set: { challenge } }); }
/** Wyzwanie działa tylko raz. */
async function takeChallenge(req: Request) {
  const s = await sessions().findOneAndUpdate({ _id: req.session._id }, { $unset: { challenge: "" } }, { returnDocument: "before" });
  return s?.challenge ?? "";
}

/** Trasy dostępne przy zablokowanej aplikacji, a za nimi straż dla całej reszty. */
export function lockRoutes(r: Router) {
  const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
  r.get("/lock", async (req, res) => {
    const { pin } = req.user;
    res.json({ name: req.user.name, size: pin?.size ?? null, passkey: !!pin && !!(await passkeys().findOne({ user_id: req.user._id })) });
  });
  r.post("/lock", async (req, res) => { await sessions().updateOne({ _id: req.session._id }, { $unset: { unlocked_until: "", admin_until: "" } }); res.json({ ok: true }); });
  r.post("/lock/open", async (req, res) => {
    const problem = await pinProblem(req.user, req.body?.pin);
    if (problem) return bad(res, ...problem);
    await unlock(req.session._id);
    res.json({ ok: true });
  });
  // Link do ustawienia nowego PIN-u idzie na adres z konta Google. Zgadywanie PIN-u nic tu nie zmienia.
  r.post("/lock/forgot", async (req, res) => {
    const { user } = req;
    if (!user.pin) return bad(res, "Na tym koncie nie ma PIN-u.");
    if (!user.email) return bad(res, "Twoje konto Google nie ma potwierdzonego adresu e-mail, więc nie mam dokąd wysłać linku.");
    const sentAt = user.pin_reset?.sent_at?.getTime() ?? 0;
    if (Date.now() - sentAt < RESEND_MS) return bad(res, "Mail już wysłaliśmy. Sprawdź skrzynkę, także folder Spam.", 429);
    if (!await countMessage(`${user._id}:mail`, MAILS_DAILY, user._id)) return bad(res, "Dziś poszło już dużo maili z linkiem. Spróbuj ponownie jutro.", 429);
    const token = randomBytes(32).toString("base64url"), until = new Date(Date.now() + LINK_MS);
    // Warunek jest w zapisie, więc kilka kliknięć naraz wyśle jeden mail.
    const mine = await users().updateOne({ _id: user._id, $or: [{ pin_reset: { $exists: false } }, { "pin_reset.sent_at": { $lte: new Date(Date.now() - RESEND_MS) } }] }, { $set: { pin_reset: { hash: hashToken(token), until, sent_at: new Date() } } });
    if (!mine.modifiedCount) return bad(res, "Mail już wysłaliśmy. Sprawdź skrzynkę, także folder Spam.", 429);
    const link = `${APP_URL}/#nowy-pin=${token}`;
    const { html, text } = lunaMail({
      title: "Nowy PIN do Luny",
      intro: [`Cześć${user.name ? `, ${user.name}` : ""}!`, "Ktoś (pewnie Ty) poprosił o zmianę PIN-u, którym blokujesz Lunę. Kliknij przycisk i ustaw nowy."],
      button: "Ustaw nowy PIN", link,
      after: ["Link działa przez 30 minut i tylko raz.", "Jeśli to nie Ty, zignoruj tę wiadomość. Twój obecny PIN dalej działa, a rozmowy są bezpieczne."],
      footer: "Ta wiadomość przyszła, bo ktoś poprosił o nowy PIN w aplikacji Luna. Nie odpowiadaj na nią.",
    });
    try { await sendMail({ to: user.email, subject: "Ustaw nowy PIN do Luny", html, text }); }
    catch (e) {
      await users().updateOne({ _id: user._id }, { $unset: { pin_reset: "" } });
      return bad(res, e instanceof MailError ? e.message : "Nie udało się wysłać maila.", 502);
    }
    res.json({ email: maskEmail(user.email) });
  });
  r.post("/lock/passkey/options", async (req, res) => {
    const keys = await passkeys().find({ user_id: req.user._id }).toArray();
    if (!keys.length) return bad(res, "Najpierw włącz odblokowanie palcem lub twarzą w Profilu.");
    const options = await generateAuthenticationOptions({ rpID: site.hostname, userVerification: "required", allowCredentials: keys.map((k) => ({ id: k._id, transports: k.transports as never })) });
    await newChallenge(req, options.challenge);
    res.json(options);
  });
  r.post("/lock/passkey/open", async (req, res) => {
    const expectedChallenge = await takeChallenge(req);
    const key = expectedChallenge && typeof req.body?.id === "string" ? await passkeys().findOne({ _id: req.body.id, user_id: req.user._id }) : null;
    const result = key && await verifyAuthenticationResponse({
      response: req.body, expectedChallenge, expectedOrigin: site.origin, expectedRPID: site.hostname, requireUserVerification: true,
      credential: { id: key._id, publicKey: new Uint8Array(Buffer.from(key.public_key, "base64")), counter: key.counter, transports: key.transports as never },
    }).catch(() => null);
    if (!result || !result.verified) return bad(res, "Nie udało się odblokować. Wpisz PIN.");
    await passkeys().updateOne({ _id: key._id }, { $set: { counter: result.authenticationInfo.newCounter } });
    await users().updateOne({ _id: req.user._id, pin: { $exists: true } }, { $set: { "pin.fails": 0, "pin.until": null } });
    await unlock(req.session._id);
    res.json({ ok: true });
  });

  r.use(async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user.pin) return next();
    const until = req.session.unlocked_until?.getTime() ?? 0;
    if (until <= Date.now()) return bad(res, "Odblokuj Lunę, żeby kontynuować.", 423);
    // Korzystanie z aplikacji przedłuża odblokowanie.
    if (until - Date.now() < OPEN_MS - 60_000) await sessions().updateOne({ _id: req.session._id, unlocked_until: { $exists: true } }, { $set: { unlocked_until: openUntil() } });
    next();
  });

  r.put("/lock/pin", async (req, res) => {
    const p = Pin.safeParse(req.body);
    if (!p.success) return bad(res, p.error.issues[0].message);
    const problem = await pinProblem(req.user, req.body?.current);
    if (problem) return bad(res, ...problem);
    await users().updateOne({ _id: req.user._id }, { $set: { pin: await newPin(p.data.pin) }, $unset: { pin_reset: "" } });
    await lockOthers(req.user._id, req.session._id);
    await unlock(req.session._id);
    res.json({ ok: true });
  });
  r.delete("/lock/pin", async (req, res) => {
    const problem = await pinProblem(req.user, req.body?.current);
    if (problem) return bad(res, ...problem);
    await dropPin(req.user._id);
    res.json({ ok: true });
  });
  // Zgubiony telefon albo cudzy komputer: kończymy wszystkie sesje oprócz tej i milkną tam powiadomienia.
  r.delete("/sessions/others", async (req, res) => {
    const others = await sessions().deleteMany({ user_id: req.user._id, _id: { $ne: req.session._id } }), here = req.body?.endpoint;
    await collection("push").deleteMany({ user_id: req.user._id, ...(typeof here === "string" && { endpoint: { $ne: here } }) });
    res.json({ closed: others.deletedCount });
  });
  r.post("/lock/passkey/new", async (req, res) => {
    if (!req.user.pin) return bad(res, "Najpierw ustaw PIN.");
    const own = await passkeys().find({ user_id: req.user._id }).toArray();
    if (own.length >= PASSKEYS_MAX) return bad(res, "Masz już dodanych dużo urządzeń. Wyłącz blokadę i ustaw ją od nowa.");
    const options = await generateRegistrationOptions({
      excludeCredentials: own.map((k) => ({ id: k._id, transports: k.transports as never })),
      rpName: "Luna", rpID: site.hostname, userName: req.user.name || "Luna", attestationType: "none",
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
    });
    await newChallenge(req, options.challenge);
    res.json(options);
  });
  r.put("/lock/passkey", async (req, res) => {
    const expectedChallenge = await takeChallenge(req);
    const result = expectedChallenge && req.user.pin && await verifyRegistrationResponse({ response: req.body, expectedChallenge, expectedOrigin: site.origin, expectedRPID: site.hostname, requireUserVerification: true }).catch(() => null);
    if (!result || !result.verified) return bad(res, "Nie udało się włączyć odblokowania palcem lub twarzą.");
    const { credential } = result.registrationInfo;
    const added = await passkeys().insertOne({ _id: credential.id, user_id: req.user._id, public_key: Buffer.from(credential.publicKey).toString("base64"), counter: credential.counter, transports: credential.transports ?? [] }).catch((e: { code?: number }) => { if (e.code !== 11000) throw e; return null; });
    if (!added) return bad(res, "To urządzenie jest już dodane.");
    res.json({ ok: true });
  });
}
