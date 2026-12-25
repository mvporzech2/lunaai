// Listy do siebie, ulubione wiadomości, garderoba i charakter Luny.
import { ObjectId } from "mongodb";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { collection, getUser, toMe, type User } from "./db.ts";
import { isDate } from "../shared/cycle.ts";
import { FAVORITES_MAX, LENGTHS, LETTER_MAX, letterDays, PAPER_IDS, soundsDark, type Paper, TEMPERS, type Favorite, type Length, type Letter, type Temper } from "../shared/keep.ts";
import { BOND_DAILY, cleanWear, PET_NAME_MAX, seasonOf, type Progress } from "../shared/wardrobe.ts";

type LetterDoc = { _id: string; user_id: string; text: string; written: string; open_on: string; opened: boolean; paper?: Paper };
type FavoriteDoc = { _id: string; user_id: string; message_id: string; conversation_id: string; text: string; saved_at: Date };
type MessageDoc = { _id: string; user_id: string; conversation_id: string; role: string; content: string };
const letters = () => collection<LetterDoc>("letters"), favorites = () => collection<FavoriteDoc>("favorites"), users = () => collection<User>("users");
const newId = () => new ObjectId().toHexString();
const LETTERS_WAITING = 50;

export async function listLetters(uid: string, today: string): Promise<Letter[]> {
  const list = await letters().find({ user_id: uid }).sort({ open_on: 1, _id: 1 }).toArray();
  return list.map((l) => ({ id: l._id, written: l.written, openOn: l.open_on, opened: l.opened, ready: l.open_on <= today, text: l.opened ? l.text : null, paper: l.paper ?? "lawenda" }));
}
/** Listy, które dziś można otworzyć po raz pierwszy. */
export const lettersReady = async (uid: string, today: string) => (await letters().find({ user_id: uid, opened: false, open_on: { $lte: today } }).sort({ open_on: 1 }).limit(3).toArray()).map((l) => ({ id: l._id, written: l.written, openOn: l.open_on }));
export const listFavorites = async (uid: string): Promise<Favorite[]> =>
  (await favorites().find({ user_id: uid }).sort({ _id: -1 }).toArray()).map((f) => ({ id: f._id, message: f.message_id, conversation: f.conversation_id, text: f.text, at: f.saved_at.toISOString() }));
export const exportKeep = async (uid: string) => ({ listy: (await letters().find({ user_id: uid }).toArray()).map((l) => ({ napisany: l.written, otwarcie: l.open_on, tresc: l.text })), ulubione: await listFavorites(uid) });

export async function progressOf(uid: string): Promise<Progress> {
  const [learn, goals, wrote, team] = await Promise.all([
    collection<{ _id: string; user_id: string; xp: number }>("learn_stats").findOne({ _id: uid }),
    collection<{ user_id: string; days: string[] }>("goals").find({ user_id: uid }, { projection: { days: 1 } }).toArray(),
    letters().countDocuments({ user_id: uid }), collection<{ user_id: string }>("team_members").countDocuments({ user_id: uid }),
  ]);
  const now = { bond: 0, drops: learn?.xp ?? 0, goals: goals.reduce((n, g) => n + g.days.length, 0), letters: wrote, team };
  // Usunięty cel, otwarty i skasowany list albo zakończony kurs nie odbierają zdobytych rzeczy.
  const u = await users().findOneAndUpdate({ _id: uid }, { $max: { "earned.goals": now.goals, "earned.letters": now.letters, "earned.team": now.team } }, { returnDocument: "after", projection: { earned: 1, bond: 1 } });
  return { ...now, ...u?.earned, bond: u?.bond?.n ?? 0 };
}
/** Litery, spacje i myślniki. Imię trafia do danych dla modelu, więc nie może udawać polecenia ani znacznika. */
export const PetName = z.string().trim().min(1, "Wpisz imię.").max(PET_NAME_MAX, `Imię może mieć najwyżej ${PET_NAME_MAX} znaków.`).regex(/^[\p{L}\d][\p{L}\d '’-]*$/u, "W imieniu mieszczą się litery, cyfry, spacje i myślniki.");
/** Dolicza serduszko, najwyżej BOND_DAILY dziennie. Warunek jest w zapisie, więc szybkie klikanie niczego nie zawyża. */
async function addHeart(uid: string, day: string) {
  const u = await users().findOneAndUpdate({ _id: uid }, [{ $set: { bond: {
    n: { $add: [{ $ifNull: ["$bond.n", 0] }, { $cond: [{ $and: [{ $eq: ["$bond.day", day] }, { $gte: ["$bond.today", BOND_DAILY] }] }, 0, 1] }] },
    today: { $cond: [{ $eq: ["$bond.day", day] }, { $min: [BOND_DAILY, { $add: ["$bond.today", 1] }] }, 1] }, day,
  } } }], { returnDocument: "before", projection: { bond: 1 } });
  const was = u?.bond, full = was?.day === day && was.today >= BOND_DAILY;
  return { bond: (was?.n ?? 0) + (full ? 0 : 1), today: full ? BOND_DAILY : (was?.day === day ? was.today : 0) + 1, gained: !full };
}

const LetterBody = z.object({ text: z.string().trim().min(1, "Napisz coś do siebie.").max(LETTER_MAX, "Ten list jest za długi."), openOn: z.string().refine(isDate, "Wybierz datę."), paper: z.enum(PAPER_IDS).default("lawenda") });
const StyleBody = z.object({ temper: z.enum(Object.keys(TEMPERS) as Temper[]), length: z.enum(Object.keys(LENGTHS) as Length[]), buddy: z.boolean() });
export function keepRoutes(r: Router, today: (req: Request) => string) {
  const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
  r.get("/letters", async (req, res) => { res.json(await listLetters(req.user._id, today(req))); });
  r.post("/letters", async (req, res) => {
    const p = LetterBody.safeParse(req.body), uid = req.user._id, day = today(req), span = letterDays(day);
    if (!p.success) return bad(res, p.error.issues[0].message);
    if (p.data.openOn < span.from || p.data.openOn > span.to) return bad(res, "List można otworzyć najwcześniej jutro, a najpóźniej za 10 lat.");
    if (await letters().countDocuments({ user_id: uid, opened: false }) >= LETTERS_WAITING) return bad(res, `Czeka już ${LETTERS_WAITING} listów. Otwórz albo usuń któryś z nich.`);
    await letters().insertOne({ _id: newId(), user_id: uid, text: p.data.text, written: day, open_on: p.data.openOn, opened: false, paper: p.data.paper });
    res.json({ letters: await listLetters(uid, day), support: soundsDark(p.data.text) });
  });
  r.post("/letters/:id/open", async (req, res) => {
    const day = today(req), l = await letters().findOneAndUpdate({ _id: req.params.id, user_id: req.user._id, open_on: { $lte: day } }, { $set: { opened: true } });
    if (!l) return bad(res, "Na ten list trzeba jeszcze poczekać.", 404);
    res.json(await listLetters(req.user._id, day));
  });
  r.delete("/letters/:id", async (req, res) => {
    await progressOf(req.user._id);
    await letters().deleteOne({ _id: req.params.id, user_id: req.user._id });
    res.json(await listLetters(req.user._id, today(req)));
  });

  r.get("/favorites", async (req, res) => { res.json(await listFavorites(req.user._id)); });
  // Rozmowa potrzebuje tylko numerów, żeby wypełnić serduszka.
  r.get("/favorites/ids", async (req, res) => { res.json((await favorites().find({ user_id: req.user._id }, { projection: { message_id: 1 } }).toArray()).map((f) => f.message_id)); });
  r.put("/favorites/:message", async (req, res) => {
    const uid = req.user._id, m = await collection<MessageDoc>("messages").findOne({ _id: req.params.message, user_id: uid, role: "assistant" });
    if (!m) return bad(res, "Nie ma już tej wiadomości.", 404);
    if (await favorites().countDocuments({ user_id: uid }) >= FAVORITES_MAX) return bad(res, `W ulubionych mieści się ${FAVORITES_MAX} wiadomości. Usuń którąś, żeby dodać nową.`);
    await favorites().updateOne({ user_id: uid, message_id: m._id }, { $setOnInsert: { _id: newId(), conversation_id: m.conversation_id, text: m.content, saved_at: new Date() } }, { upsert: true });
    res.json({ ok: true });
  });
  r.delete("/favorites/:message", async (req, res) => { await favorites().deleteOne({ message_id: req.params.message, user_id: req.user._id }); res.json({ ok: true }); });

  r.get("/wardrobe", async (req, res) => { res.json(await progressOf(req.user._id)); });
  r.put("/wear", async (req, res) => {
    const uid = req.user._id;
    await users().updateOne({ _id: uid }, { $set: { wear: cleanWear(req.body, await progressOf(uid), seasonOf(today(req))) } });
    res.json(toMe(await getUser(uid)));
  });
  r.put("/pet", async (req, res) => {
    const p = PetName.safeParse(req.body?.name);
    if (!p.success) return bad(res, p.error.issues[0].message);
    await users().updateOne({ _id: req.user._id }, { $set: { pet_name: p.data } });
    res.json(toMe(await getUser(req.user._id)));
  });
  r.post("/pet/heart", async (req, res) => { res.json(await addHeart(req.user._id, today(req))); });
  r.put("/style", async (req, res) => {
    const p = StyleBody.safeParse(req.body);
    if (!p.success) return bad(res, "Nieprawidłowe ustawienie.");
    await users().updateOne({ _id: req.user._id }, { $set: { style: p.data } });
    res.json(toMe(await getUser(req.user._id)));
  });
}
