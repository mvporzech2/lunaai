// Panel administratora. Trzy zamki: konto z właściwym adresem Google, odblokowana aplikacja i PIN podany przy wejściu do panelu.
// Dla każdej innej osoby te adresy nie istnieją (404). Każde zajrzenie do cudzych danych i każda zmiana trafiają do dziennika.
import express, { type Request, type Response, type Router } from "express";
import { ObjectId, type Binary } from "mongodb";
import { z } from "zod";
import { BLOCK_DAYS_MAX, type AdminAction, type AdminBottle, type AdminList, type AdminLog, type AdminMessage, type AdminPhoto, type AdminTalk, type AdminUser } from "../shared/admin.ts";
import { readable } from "../shared/blocks.ts";
import type { ChatMeta } from "../shared/types.ts";
import { adminSetAge, blockOf, collection, currentAge, isAdmin, isMinor, updateProfile, type SessionDoc, type User } from "./db.ts";
import { maskEmail, pinProblem } from "./lock.ts";
import { firstIssue, MIN_AGE, profileFields } from "./profil.ts";

const OPEN_MS = 15 * 60_000, PAGE = 40, LOG_MS = 365 * 86_400_000;
type MessageDoc = { _id: string; user_id: string; conversation_id: string; role: "user" | "assistant"; content: string; meta: ChatMeta; created_at: Date };
type LogDoc = { _id: string; at: Date; admin: string; action: AdminAction; target: string; who: string; detail: string; expires_at: Date };
const users = () => collection<User>("users"), messages = () => collection<MessageDoc>("messages"), talks = () => collection<{ _id: string; user_id: string; title: string; updated_at: Date }>("conversations");
const photos = () => collection<{ _id: string; user_id: string; conversation_id: string; data: Binary; expires_at: Date }>("photos"), logs = () => collection<LogDoc>("admin_log");
const bottles = () => collection<{ _id: string; user_id: string; text: string; sign: string; sent_at: Date; opened_at: Date | null; reported?: boolean; sunk?: boolean }>("bottles");
const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
const Edit = z.object({ ...profileFields, age: z.number("Podaj wiek.").int().min(MIN_AGE, `Luna jest dla osób od ${MIN_AGE} lat.`).max(120, "Sprawdź wiek.") }).partial();
const Block = z.object({ days: z.number().int().min(1, "Podaj liczbę dni.").max(BLOCK_DAYS_MAX, "To za dużo dni. Wybierz blokadę na stałe.").nullable(), reason: z.string().trim().max(300) });
const Search = z.object({ q: z.string().trim().max(80).default(""), skip: z.number().int().min(0).max(1e6).default(0) });

async function describe(list: User[]): Promise<AdminUser[]> {
  const said = new Map((await messages().aggregate<{ _id: string; n: number; last: Date }>([
    { $match: { user_id: { $in: list.map((u) => u._id) }, role: "user" } }, { $group: { _id: "$user_id", n: { $sum: 1 }, last: { $max: "$created_at" } } }]).toArray()).map((x) => [x._id, x]));
  return list.map((u) => ({
    id: u._id, email: u.email, name: u.name, age: currentAge(u), minor: isMinor(u), gender: u.gender, height: u.height, relationship: u.relationship, onboarded: !!u.consent_at, pin: !!u.pin,
    created: u.created_at.toISOString(), said: said.get(u._id)?.n ?? 0, last: said.get(u._id)?.last.toISOString() ?? null, block: blockOf(u), admin: isAdmin(u),
  }));
}

/** remove: usuwa konto razem z trwającą odpowiedzią, tak samo jak z Profilu. false, gdy Luna jeszcze komuś odpowiada. */
export function adminRoutes(api: Router, remove: (uid: string) => Promise<boolean>) {
  const r = express.Router(), sessions = () => collection<SessionDoc>("sessions");
  api.use("/admin", (req, res, next) => { if (isAdmin(req.user)) r(req, res, next); else next(); });
  const until = () => new Date(Date.now() + OPEN_MS);
  const note = (req: Request, action: AdminAction, u?: User, detail = "") =>
    logs().insertOne({ _id: new ObjectId().toHexString(), at: new Date(), admin: req.user._id, action, target: u?._id ?? "", who: u ? `${u.name || "bez imienia"}, ${maskEmail(u.email)}` : "", detail, expires_at: new Date(Date.now() + LOG_MS) });

  r.post("/open", async (req, res) => {
    if (!req.user.pin) return bad(res, "Najpierw ustaw PIN w Profilu. Bez niego panel się nie otworzy.", 428);
    const problem = await pinProblem(req.user, req.body?.pin);
    if (problem) return bad(res, ...problem);
    await sessions().updateOne({ _id: req.session._id }, { $set: { admin_until: until() } });
    await note(req, "open");
    res.json({ ok: true });
  });
  r.use(async (req, res, next) => {
    const left = (req.session.admin_until?.getTime() ?? 0) - Date.now();
    if (!req.user.pin || left <= 0) return bad(res, "Podaj PIN, żeby wejść do panelu.", 428);
    if (left < OPEN_MS - 60_000) await sessions().updateOne({ _id: req.session._id, admin_until: { $exists: true } }, { $set: { admin_until: until() } });
    next();
  });

  // POST, żeby szukane imię albo adres nie trafiły do adresu strony i logów serwera.
  r.post("/search", async (req, res) => {
    const p = Search.safeParse(req.body ?? {});
    if (!p.success) return bad(res, "Skróć szukany tekst.");
    const like = { $regex: p.data.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }, where = p.data.q ? { $or: [{ name: like }, { email: like }] } : {};
    const [list, total] = await Promise.all([users().find(where).sort({ created_at: -1, _id: -1 }).skip(p.data.skip).limit(PAGE).toArray(), users().countDocuments(where)]);
    res.json({ users: await describe(list), total } satisfies AdminList);
  });
  r.get("/log", async (_req, res) => {
    res.json((await logs().find().sort({ _id: -1 }).limit(200).toArray()).map((l): AdminLog => ({ id: l._id, at: l.at.toISOString(), action: l.action, who: l.who, detail: l.detail })));
  });

  const one = express.Router({ mergeParams: true });
  const targets = new WeakMap<Request, User>(), of = (req: Request) => targets.get(req)!;
  r.use("/users/:uid", async (req, res, next) => {
    const u = await users().findOne({ _id: req.params.uid });
    if (!u) return bad(res, "Nie ma już takiego konta.", 404);
    targets.set(req, u);
    next();
  }, one);
  const fresh = async (res: Response, uid: string) => { const u = await users().findOne({ _id: uid }); if (u) res.json((await describe([u]))[0]); else bad(res, "Nie ma już takiego konta.", 404); };

  one.get("/", async (req, res) => { await fresh(res, of(req)._id); });
  one.patch("/", async (req, res) => {
    const p = Edit.safeParse(req.body), u = of(req);
    if (!p.success) return bad(res, firstIssue(p.error));
    if (!u.consent_at) return bad(res, "Ta osoba nie uzupełniła jeszcze profilu.", 409);
    const { age, ...rest } = p.data, newAge = age !== undefined && (age !== currentAge(u) || (u.teen_flag && age >= 18));
    const changed = [...(Object.keys(rest) as (keyof typeof rest)[]).filter((k) => rest[k] !== undefined && rest[k] !== u[k]), ...(newAge ? ["age"] : [])];
    if (changed.length) {
      const names: Record<string, string> = { name: "imię", gender: "płeć", height: "wzrost", relationship: "status związku", age: `wiek z ${currentAge(u)} na ${age}` };
      await note(req, "edit", u, changed.map((k) => names[k]).join(", "));
      await updateProfile(u._id, rest);
      if (newAge) await adminSetAge({ _id: u._id }, age);
    }
    await fresh(res, u._id);
  });
  one.put("/block", async (req, res) => {
    const p = Block.safeParse(req.body), u = of(req);
    if (!p.success) return bad(res, firstIssue(p.error));
    if (isAdmin(u)) return bad(res, "Konta administratora nie da się zablokować.", 403);
    const { days, reason } = p.data;
    await note(req, "block", u, `${days === null ? "na stałe" : `liczba dni: ${days}`}${reason && `, powód: ${reason}`}`);
    await users().updateOne({ _id: u._id }, { $set: { blocked: { until: days === null ? null : new Date(Date.now() + days * 86_400_000), reason, at: new Date() } } });
    await fresh(res, u._id);
  });
  one.delete("/block", async (req, res) => {
    const u = of(req);
    await note(req, "unblock", u);
    await users().updateOne({ _id: u._id }, { $unset: { blocked: "" } });
    await fresh(res, u._id);
  });
  one.delete("/", async (req, res) => {
    const u = of(req);
    if (isAdmin(u)) return bad(res, "Swoje konto usuniesz w Profilu.", 403);
    if (!await remove(u._id)) return bad(res, "Luna właśnie odpowiada tej osobie. Spróbuj ponownie za chwilę.", 409);
    await note(req, "remove", u);
    res.json({ ok: true });
  });

  one.get("/talks", async (req, res) => {
    const uid = of(req)._id, [list, counts] = await Promise.all([talks().find({ user_id: uid }).sort({ updated_at: -1 }).limit(1000).toArray(),
      messages().aggregate<{ _id: string; n: number }>([{ $match: { user_id: uid } }, { $group: { _id: "$conversation_id", n: { $sum: 1 } } }]).toArray()]);
    const n = new Map(counts.map((c) => [c._id, c.n]));
    res.json(list.map((c): AdminTalk => ({ id: c._id, title: c.title, updated: c.updated_at.toISOString(), count: n.get(c._id) ?? 0 })));
  });
  one.get("/talks/:id", async (req, res) => {
    const u = of(req), talk = await talks().findOne({ _id: req.params.id, user_id: u._id });
    if (!talk) return bad(res, "Nie ma już tej rozmowy.", 404);
    await note(req, "talk", u, talk.title);
    const [list, kept] = await Promise.all([messages().find({ user_id: u._id, conversation_id: talk._id }).sort({ _id: 1 }).toArray(), photos().distinct("_id", { user_id: u._id, conversation_id: talk._id })]);
    res.json(list.map((m): AdminMessage => ({ id: m._id, mine: m.role === "user", text: m.role === "user" ? m.content : readable(m.content), at: m.created_at.toISOString(), photo: m.meta.photo ?? null, hasPhoto: !!m.meta.photo && kept.includes(m.meta.photo), support: m.meta.support ?? null })));
  });
  one.get("/photos", async (req, res) => {
    const u = of(req), list = await photos().find({ user_id: u._id, expires_at: { $gt: new Date() } }, { projection: { data: 0 } }).sort({ _id: -1 }).limit(500).toArray();
    if (list.length) await note(req, "photos", u, `liczba zdjęć: ${list.length}`);
    res.json(list.map((p): AdminPhoto => ({ id: p._id, at: new ObjectId(p._id).getTimestamp().toISOString(), until: p.expires_at.toISOString(), talk: p.conversation_id })));
  });
  one.get("/photos/:id", async (req, res) => {
    const p = await photos().findOne({ _id: req.params.id, user_id: of(req)._id });
    if (!p) return bad(res, "Tego zdjęcia już nie ma.", 404);
    res.type("image/jpeg").send(Buffer.from(p.data.buffer));
  });
  one.get("/bottles", async (req, res) => {
    const u = of(req), list = await bottles().find({ user_id: u._id }).sort({ sent_at: -1 }).limit(500).toArray();
    if (list.length) await note(req, "bottles", u, `liczba listów: ${list.length}`);
    // Numer butelki to klucz do jej otwarcia, więc do panelu trafia tylko jego początek.
    res.json(list.map((b): AdminBottle => ({ id: b._id.slice(0, 8), text: b.text, sign: b.sign, sent: b.sent_at.toISOString(), opened: !!b.opened_at, reported: !!b.reported, sunk: !!b.sunk })));
  });
}
