// Nauka ze znajomymi: zaproszenie linkiem i wspólne krople. Nikt nie widzi imienia, maila ani wieku innych osób.
import { randomBytes } from "node:crypto";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { collection, countMessage, isMinor } from "./db.ts";
import { addCopy, dropCopy, sharable } from "./learn.ts";
import { LANGUAGES, UNITS, type Lang } from "../shared/languages.ts";
import { lessonCount, type Unit } from "../shared/learn.ts";
import { NICKS, TEAM_CODE, TEAM_MAX, type Invite, type Team } from "../shared/team.ts";
import { NAKED } from "../shared/wardrobe.ts";

/** Kurs jest tu skopiowany, więc działa też po usunięciu go przez osobę, która zaprosiła. */
type TeamDoc = { _id: string; title: string; lang: string | null; units: Unit[]; total: number; adult: boolean; expires_at: Date };
type MemberDoc = { _id: string; user_id: string; team: string; course: string; nick: string; seat: number; xp: number; done: string[]; joined: Date; expires_at: Date };
const teams = () => collection<TeamDoc>("teams"), members = () => collection<MemberDoc>("team_members");
const LANG_DAYS = 30, DAILY = 10;
const live = () => ({ expires_at: { $gt: new Date() } });

/** Kurs dorosłej osoby może dotyczyć tematów, których Luna nie prowadzi z osobami poniżej 18 lat. */
export const forAdults = (text: string) => /hazard|kasyn|poker|ruletk|bukmach|zakład(y|ów|ach)?\s+sport|\bpiw(o|a|em|ie|owar)|wódk|whisk|\bwin(o|em|iar)|degustacj\p{L}*\s+win|drink|koktajl|nikotyn|papieros|tyto[nń]|\bvap|cygar|marihuan|konopi/iu.test(text)
  || (/alkohol/iu.test(text) && !/chemi|fenol|organiczn/iu.test(text));

export async function listTeams(uid: string): Promise<Team[]> {
  const mine = await members().find({ user_id: uid, ...live() }).sort({ joined: -1 }).toArray(), codes = mine.map((m) => m.team);
  if (!codes.length) return [];
  const [docs, all] = await Promise.all([teams().find({ _id: { $in: codes } }, { projection: { units: 0 } }).toArray(), members().find({ team: { $in: codes } }).sort({ joined: 1 }).toArray()]);
  const wear = new Map((await collection<{ _id: string; wear?: { color?: string } }>("users").find({ _id: { $in: all.map((m) => m.user_id) } }, { projection: { wear: 1 } }).toArray()).map((u) => [u._id, u.wear?.color ?? NAKED.color]));
  return mine.flatMap((m) => {
    const t = docs.find((d) => d._id === m.team);
    return t ? [{ code: t._id, course: m.course, title: t.title, total: t.total, expires: t.expires_at.toISOString(), members: all.filter((x) => x.team === t._id).map((x) => ({ nick: x.nick, color: wear.get(x.user_id) ?? NAKED.color, xp: x.xp, done: x.done.length, me: x.user_id === uid })) }] : [];
  });
}
export const exportTeams = async (uid: string) => (await members().find({ user_id: uid }).toArray()).map((m) => ({ pseudonim: m.nick, krople: m.xp, lekcje: m.done }));

export function teamRoutes(r: Router) {
  const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
  const gone = "To zaproszenie wygasło albo link jest niepełny. Poproś o nowy.";
  const find = async (code: unknown) => (typeof code === "string" && TEAM_CODE.test(code) ? teams().findOne({ _id: code, ...live() }) : null);
  /** Zajmuje wolne miejsce. Numer miejsca jest unikalny w drużynie, więc dwie osoby naraz nie przekroczą limitu. */
  async function sit(t: TeamDoc, uid: string, course: string, nick: string) {
    for (let seat = 0; seat < TEAM_MAX; seat++) {
      try { await members().insertOne({ _id: `${t._id}:${uid}`, user_id: uid, team: t._id, course, nick, seat, xp: 0, done: [], joined: new Date(), expires_at: t.expires_at }); return true; }
      catch (e) { if ((e as { code?: number }).code !== 11000) throw e; if (await members().findOne({ _id: `${t._id}:${uid}` })) return true; }
    }
    return false;
  }
  r.get("/teams", async (req, res) => { res.json(await listTeams(req.user._id)); });
  r.post("/teams", async (req, res) => {
    const p = z.object({ course: z.string().max(40), nick: z.enum(NICKS) }).safeParse(req.body), uid = req.user._id;
    if (!p.success) return bad(res, "Wybierz swój pseudonim.");
    const { course, nick } = p.data, lang = Object.hasOwn(LANGUAGES, course) ? course as Lang : null;
    const old = await members().findOne({ user_id: uid, course, ...live() });
    if (old) { res.json(await listTeams(uid)); return; }
    const c = lang ? null : await sharable(uid, course);
    if (!lang && !c) return bad(res, "Nie ma takiego kursu.", 404);
    if (!await countMessage(`${uid}:razem`, DAILY, uid)) return bad(res, "Na dziś wystarczy zaproszeń. Wróć jutro!", 429);
    const units = c?.units ?? [], title = lang ? LANGUAGES[lang].name : c!.title;
    const t: TeamDoc = {
      _id: randomBytes(12).toString("base64url"), title, lang, units, total: lang ? UNITS.reduce((n, u) => n + u.lessons.length, 0) : lessonCount(units),
      adult: !!c && !c.minor && forAdults([c.topic, title, ...units.map((u) => u.title)].join(" ")), expires_at: c?.expires_at ?? new Date(Date.now() + LANG_DAYS * 86_400_000),
    };
    await teams().insertOne(t);
    await sit(t, uid, course, nick);
    res.json(await listTeams(uid));
  });
  r.get("/teams/:code", async (req, res) => {
    const t = await find(req.params.code);
    if (!t) return bad(res, gone, 404);
    const all = await members().find({ team: t._id }).toArray(), taken = all.map((m) => m.nick);
    res.json({ title: t.title, lessons: t.total, people: all.length, free: NICKS.filter((n) => !taken.includes(n)), member: all.some((m) => m.user_id === req.user._id), expires: t.expires_at.toISOString() } satisfies Invite);
  });
  r.post("/teams/:code/join", async (req: Request, res) => {
    const t = await find(req.params.code), nick = z.enum(NICKS).safeParse(req.body?.nick), uid = req.user._id;
    if (!t) return bad(res, gone, 404);
    const all = await members().find({ team: t._id }).toArray();
    if (all.some((m) => m.user_id === uid)) { res.json(await listTeams(uid)); return; }
    if (t.adult && isMinor(req.user)) return bad(res, "Ten kurs jest tylko dla osób od 18 lat.", 403);
    if (!nick.success || all.some((m) => m.nick === nick.data)) return bad(res, "Ten pseudonim jest już zajęty. Wybierz inny.", 409);
    if (all.length >= TEAM_MAX) return bad(res, `W jednej drużynie mieści się ${TEAM_MAX} osób.`, 409);
    if (t.lang && await members().findOne({ user_id: uid, course: t.lang, ...live() })) return bad(res, "Uczysz się już tego języka w innej drużynie. Najpierw z niej wyjdź.", 409);
    if (!await countMessage(`${uid}:razem`, DAILY, uid)) return bad(res, "Na dziś wystarczy nowych drużyn. Wróć jutro!", 429);
    const course = t.lang ?? await addCopy(req.user, t.title, t.units, t.expires_at);
    const seated = await sit(t, uid, course, nick.data);
    // Zabrakło miejsca albo drugie kliknięcie było szybsze: ta kopia kursu nie jest już potrzebna.
    if (!t.lang && (await members().findOne({ _id: `${t._id}:${uid}` }))?.course !== course) await dropCopy(uid, course);
    if (!seated) return bad(res, `W jednej drużynie mieści się ${TEAM_MAX} osób.`, 409);
    res.json(await listTeams(uid));
  });
  // Kurs zostaje na koncie, znika tylko miejsce w drużynie. Po ostatniej osobie znika też zaproszenie.
  r.delete("/teams/:code", async (req, res) => {
    const { code } = req.params;
    await members().deleteOne({ _id: `${code}:${req.user._id}` });
    if (TEAM_CODE.test(code) && !await members().countDocuments({ team: code })) await teams().deleteOne({ _id: code });
    res.json(await listTeams(req.user._id));
  });
}
