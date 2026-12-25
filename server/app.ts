import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import * as db from "./db.ts";
import { authRoutes, requireUser } from "./auth.ts";
import { APP_URL } from "./config.ts";
import { chat, ChatFailure, HISTORY } from "./ai.ts";
import { GENDERS, RELATIONSHIPS, type Gender, type Relationship } from "../shared/types.ts";
import { diffDays, isDate } from "../shared/cycle.ts";
import { cleanTags } from "../shared/log.ts";
import { DATE_KINDS, daysIn, FACTORS, weekStart, type DateKind, type Factor } from "../shared/life.ts";
import * as life from "./life.ts";
import { safeZone } from "./zegar.ts";
import { lockRoutes, pinProblem, pinResetRoutes } from "./lock.ts";
import { cronRoute, pushRoutes } from "./push.ts";
import { makeWeek, MIN_MESSAGES } from "./weekly.ts";
import { exportLearn, learnRoutes, learnTick } from "./learn.ts";
import { exportKeep, keepRoutes, PetName } from "./keep.ts";
import { bottleOpenRoutes, bottleRoutes, exportBottles } from "./bottles.ts";
import { partyRoutes } from "./party.ts";
import { exportTeams, teamRoutes } from "./teams.ts";
import { listPlans, PlanError, planRoutes } from "./plans.ts";
import { TASK_HINT } from "./hints.ts";
import { MODE_IDS } from "../shared/modes.ts";
import { openYear, yearRoutes } from "./year.ts";
import { cleanWear, NO_PROGRESS } from "../shared/wardrobe.ts";
import { checkPhoto, dropPhoto, extraRoutes, listGoals, PHOTO, photoUrls, savePhoto } from "./extras.ts";

const LIMIT = Number(process.env.DAILY_MESSAGE_LIMIT || 200);
const MIN_AGE = 13;
/** Samo API, wspólne dla zwykłego serwera (index.ts) i Vercel (api/index.ts). Nie importuj tu Vite ani lokalnej bazy. */
export const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY" });
  // Zmiany tylko z własnej strony (dodatkowo do SameSite=Lax).
  const { origin } = req.headers, from = req.get("sec-fetch-site");
  if (!["GET", "HEAD"].includes(req.method) && ((origin && origin !== new URL(APP_URL).origin) || from === "cross-site" || from === "same-site")) {
    res.status(403).json({ error: `Otwórz aplikację pod adresem ${APP_URL}.` });
    return;
  }
  next();
});

const api = express.Router();
app.use("/api", (_req, res, next) => { res.set({ "Cache-Control": "no-store", "Cross-Origin-Resource-Policy": "same-origin" }); next(); }, api);
// Bez logowania czytamy tylko małe zapytania. Duże dopiero po sprawdzeniu, kto pyta i czy odblokował Lunę.
const small = express.json({ limit: "64kb" });
api.use(["/auth", "/pin-reset", "/bottle", "/lock"], small);
authRoutes(api);
cronRoute(api);
learnTick(api);
pinResetRoutes(api);
bottleOpenRoutes(api);
api.use(requireUser);
// Trasy blokady same pilnują, co wolno przed odblokowaniem.
api.use("/sessions", small);
lockRoutes(api);
api.use("/health/import", express.json({ limit: "4mb" }));
api.use(["/chat", "/learn/read"], express.json({ limit: "400kb" }));
api.use(small);

const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
/** Data lokalna przeglądarki; strefy czasowe dają najwyżej ±1 dzień od UTC. */
function localToday(req: Request): string {
  const utc = new Date().toISOString().slice(0, 10);
  const d = req.get("x-today");
  return isDate(d) && Math.abs(diffDays(d, utc)) <= 1 ? d : utc;
}

/** Dzień, w którym można coś zapisać. Dolna granica chroni też bazę przed zapełnianiem zmyślonymi latami. */
const past = (d: string, today: string) => isDate(d) && d <= today && d >= "1950-01-01";
/** Strefa czasowa przeglądarki, żeby Luna znała godzinę użytkownika, a nie serwera. */
const zoneOf = (req: Request) => safeZone(req.get("x-zone"));

const profileFields = {
  name: z.string().trim().min(1, "Podaj imię.").max(40),
  gender: z.enum(Object.keys(GENDERS) as Gender[], "Wybierz płeć."),
  height: z.number("Podaj wzrost.").int().min(80, "Sprawdź wzrost.").max(250, "Sprawdź wzrost."),
  relationship: z.enum(Object.keys(RELATIONSHIPS) as Relationship[], "Wybierz status związku."),
};
const Onboarding = z.object({
  ...profileFields, age: z.number("Podaj wiek.").int().min(0).max(120, "Sprawdź wiek."),
  consent: z.literal(true, "Zgoda jest potrzebna, żeby prowadzić notatki."), parentConsent: z.boolean(), healthTab: z.boolean(), petName: PetName.optional(),
  // Na start można wybrać wszystko, czego nie trzeba odblokować.
  wear: z.unknown().optional().transform((w) => cleanWear(w, NO_PROGRESS, "zima")),
});
const ProfilePatch = z.object({ ...profileFields, healthTab: z.boolean() }).partial();
const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Sprawdź dane.";

api.get("/me", (req, res) => { res.json(db.toMe(req.user)); });
api.post("/onboarding", async (req, res) => {
  if (req.user.consent_at) return bad(res, "Profil jest już uzupełniony.", 409);
  const p = Onboarding.safeParse(req.body);
  if (!p.success) return bad(res, firstIssue(p.error));
  if (p.data.age < MIN_AGE) return bad(res, `Luna jest dla osób od ${MIN_AGE} lat.`);
  if (p.data.age < 16 && !p.data.parentConsent) return bad(res, "Potrzebna jest zgoda rodzica lub opiekuna.");
  if (!await db.saveOnboarding(req.user._id, { ...p.data, healthTab: p.data.healthTab && p.data.gender === "female" })) return bad(res, "Profil jest już uzupełniony.", 409);
  res.json(db.toMe(await db.getUser(req.user._id)));
});
api.delete("/account", async (req, res) => {
  const problem = await pinProblem(req.user, req.body?.current);
  if (problem) return bad(res, ...problem);
  // Trwająca odpowiedź mogłaby jeszcze coś zapisać, więc najpierw ją kończymy.
  // Blokada jest w bazie, bo na Vercel odpowiedź może powstawać w innej instancji.
  active.get(req.user._id)?.abort();
  if (!await db.lockChat(req.user._id, 30_000)) return bad(res, "Luna jeszcze odpowiada. Spróbuj ponownie za chwilę.", 409);
  await db.deleteUser(req.user._id);
  res.clearCookie("luna_session", { path: "/" }).json({ ok: true });
});
api.use((req, res, next) => { if (req.user.consent_at) next(); else bad(res, "Najpierw uzupełnij profil.", 403); });

// Wieku nie da się zmienić z aplikacji: inaczej nastolatek wyłączyłby ochronę jednym kliknięciem.
api.patch("/me", async (req, res) => {
  const p = ProfilePatch.safeParse(req.body);
  if (!p.success) return bad(res, firstIssue(p.error));
  await db.updateProfile(req.user._id, p.data);
  res.json(db.toMe(await db.getUser(req.user._id)));
});
api.get("/export", async (req, res) => {
  const id = req.user._id;
  if (!await db.countMessage(`${id}:eksport`, 20, id)) return bad(res, "Dziś pobrano już dane wiele razy. Wróć jutro.", 429);
  const [informacje, okresy, dziennik, conversations, nastroj, wazneDaty, plany, tygodnie, cele, nauka, zapisane, druzyny, planyPrzygotowan, butelki, wiadomosci] = await Promise.all([db.getSummary(id), db.listPeriods(id), db.listLogs(id), db.listConversations(id), life.listMoods(id), life.listDates(id), life.listFollowUps(id), life.listWeeks(id), listGoals(id), exportLearn(id), exportKeep(id), exportTeams(id), listPlans(id), exportBottles(id), db.allMessages(id)]);
  const rozmowy = conversations.map((c) => ({ ...c, wiadomosci: wiadomosci.get(c.id) ?? [] }));
  res.attachment("luna-moje-dane.json").json({ profil: db.toMe(req.user), informacje, wazneDaty, plany, planyPrzygotowan, nastroj, tygodnie, cele, nauka, ...zapisane, butelki, druzyny, okresy, dziennik, rozmowy });
});

// ---------- dzień, nastrój, daty, tydzień ----------
api.get("/today", async (req, res) => { const day = localToday(req); res.json({ ...await life.getToday(req.user, day), year: openYear(day) }); });
api.post("/follow-ups/:id/open", async (req, res) => {
  const f = await life.takeFollowUp(req.user._id, req.params.id);
  if (!f) return bad(res, "Ta sprawa jest już zamknięta.", 404);
  const conversationId = await db.createConversation(req.user._id, f.title);
  await db.addMessage(req.user._id, conversationId, "assistant", f.question);
  res.json({ conversationId });
});
api.delete("/follow-ups/:id", async (req, res) => { await life.takeFollowUp(req.user._id, req.params.id); res.json({ ok: true }); });

const MoodBody = z.object({ score: z.number().int().min(1).max(5), factors: z.array(z.enum(Object.keys(FACTORS) as Factor[])).max(10), note: z.string().trim().max(500) });
api.get("/moods", async (req, res) => { res.json(await life.listMoods(req.user._id)); });
api.put("/moods/:date", async (req, res) => {
  const { date } = req.params;
  if (!past(date, localToday(req))) return bad(res, "Nieprawidłowa data.");
  const p = MoodBody.safeParse(req.body);
  if (!p.success) return bad(res, "Wybierz nastrój.");
  await life.saveMood(req.user._id, { date, ...p.data, factors: [...new Set(p.data.factors)] });
  res.json(await life.listMoods(req.user._id));
});
api.delete("/moods/:date", async (req, res) => { await life.deleteMood(req.user._id, req.params.date); res.json(await life.listMoods(req.user._id)); });

const DateBody = z.object({
  kind: z.enum(Object.keys(DATE_KINDS) as DateKind[]), who: z.string().trim().max(60),
  day: z.number().int().min(1).max(31), month: z.number().int().min(1).max(12), year: z.number().int().min(1900).max(2100).nullable(),
}).refine((d) => d.day <= daysIn(d.month));
api.get("/dates", async (req, res) => { res.json(await life.listDates(req.user._id)); });
api.post("/dates", async (req, res) => {
  const p = DateBody.safeParse(req.body);
  if (!p.success) return bad(res, "Sprawdź datę.");
  await life.saveDate(req.user._id, p.data);
  res.json(await life.listDates(req.user._id));
});
api.delete("/dates/:id", async (req, res) => { await life.deleteDate(req.user._id, req.params.id); res.json(await life.listDates(req.user._id)); });

const weekly = async (req: Request) => {
  const current = weekStart(localToday(req));
  return { weeks: await life.listWeeks(req.user._id), current, messages: (await life.weekMessages(req.user._id, current)).length };
};
api.get("/weekly", async (req, res) => { res.json(await weekly(req)); });
api.post("/weekly", async (req, res) => {
  // Liczy się do dziennego limitu, bo to też zapytanie do modelu.
  if (!await db.countMessage(req.user._id, LIMIT)) return bad(res, "To już limit na dziś. Wróć jutro!", 429);
  try {
    if (!await makeWeek(req.user, weekStart(localToday(req)))) return bad(res, `Napisz w tym tygodniu jeszcze trochę. Potrzebuję co najmniej ${MIN_MESSAGES} wiadomości.`);
  } catch (e) {
    if (e instanceof ChatFailure) return bad(res, e.message, 502);
    throw e;
  }
  res.json(await weekly(req));
});
pushRoutes(api);
learnRoutes(api, localToday);
teamRoutes(api);
extraRoutes(api, localToday, LIMIT);
keepRoutes(api, localToday);
bottleRoutes(api);
partyRoutes(api);
planRoutes(api, localToday);
yearRoutes(api, localToday);

// ---------- rozmowy ----------
api.get("/conversations", async (req, res) => { res.json(await db.listConversations(req.user._id)); });
api.get("/conversations/:id", async (req, res) => {
  const { id } = req.params;
  if (!await db.ownsConversation(req.user._id, id)) return bad(res, "Nie ma takiej rozmowy.", 404);
  res.json(await db.listMessages(req.user._id, id));
});
api.delete("/conversations/:id", async (req, res) => { await db.deleteConversation(req.user._id, req.params.id); res.json({ ok: true }); });

const ChatBody = z.object({ conversationId: z.string().max(40).nullable(), text: z.string().trim().min(1, "Napisz coś.").max(8000, "Wiadomość jest za długa."), photo: z.string().max(350_000).regex(PHOTO, "Tego zdjęcia nie da się wysłać.").optional(),
  mode: z.enum(MODE_IDS).optional(), /** Zdjęcie zadania do wytłumaczenia krok po kroku. */ task: z.boolean().optional(), voice: z.boolean().optional() });
const PHOTO_LIMIT = 20;
const active = new Map<string, AbortController>();
api.post("/chat", async (req, res) => {
  const body = ChatBody.safeParse(req.body);
  if (!body.success) return bad(res, firstIssue(body.error));
  const { user } = req;
  const { text, conversationId, photo, mode, task, voice } = body.data;
  if (conversationId != null && !await db.ownsConversation(user._id, conversationId)) return bad(res, "Nie ma takiej rozmowy.", 404);
  // Krótko czekamy: po kliknięciu „Zatrzymaj” poprzednia odpowiedź może się jeszcze domykać.
  const lock = await db.lockChat(user._id, 6000);
  if (!lock) return bad(res, "Poczekaj, aż skończę poprzednią odpowiedź.", 429);

  const abort = new AbortController();
  active.set(user._id, abort);
  res.on("close", () => abort.abort());
  let conv = "", messageId = "", photoId = "", hint = "", crisis = false;
  const release = async () => { active.delete(user._id); await db.unlockChat(user._id, lock).catch(console.error); };
  try {
    if (!await db.countMessage(user._id, LIMIT)) { await release(); return bad(res, "To już limit wiadomości na dziś. Wróć jutro!", 429); }
    if (photo) {
      if (!await db.countMessage(`${user._id}:foto`, PHOTO_LIMIT, user._id)) { await release(); return bad(res, "To już limit zdjęć na dziś. Napisz mi o tym słowami.", 429); }
      const verdict = await checkPhoto(photo);
      if (verdict === "sexual" || verdict === "violence") {
        await release();
        return bad(res, verdict === "sexual" ? "Tego zdjęcia nie mogę obejrzeć. Nie zostało zapisane. Jeśli ktoś naciska na takie zdjęcia albo nimi grozi, napisz mi o tym." : "To zdjęcie jest zbyt drastyczne, więc go nie obejrzę. Nie zostało zapisane. Możesz mi o tym opowiedzieć.", 422);
      }
      if (verdict === "selfharm") { crisis = true; hint = "\n\nUżytkownik dołączył zdjęcie, którego nie widzisz, bo może pokazywać samookaleczenie albo list pożegnalny. Zareaguj spokojnie i ciepło, zapytaj wprost, czy jest teraz bezpiecznie, i zachęć do kontaktu z człowiekiem pod numerem z zasad."; }
    }
    conv = conversationId ?? await db.createConversation(user._id, text.length > 42 ? `${text.slice(0, 40).trimEnd()}…` : text, mode);
    if (photo && !crisis) { if (task) hint = TASK_HINT; }
    if (photo && !crisis) photoId = await savePhoto(user._id, conv, photo);
    messageId = await db.addMessage(user._id, conv, "user", text, photoId ? { photo: photoId } : {});
  } catch (e) { await release(); if (e instanceof ChatFailure) return bad(res, e.message, 502); throw e; }
  res.writeHead(200, { "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  const send = (type: string, data: unknown) => { if (!abort.signal.aborted) res.write(`data: ${JSON.stringify({ type, data })}\n\n`); };
  send("start", { conversationId: conv, photo: photoId || undefined });
  if (crisis) send("support", "crisis");
  const undo = async () => { await db.dropMessage(messageId, conv); if (photoId) await dropPhoto(user._id, photoId); };
  // Rozmowa mogła zostać usunięta w trakcie odpowiedzi.
  const alive = () => db.ownsConversation(user._id, conv);
  try {
    const history = await db.listMessages(user._id, conv, HISTORY);
    // Model widzi dwa ostatnie zdjęcia z niedawnych wiadomości.
    const photos = await photoUrls(user._id, history.slice(-7).flatMap((m) => m.meta.photo ?? []).slice(-2));
    const { text: answer, meta } = await chat(user, history, localToday(req), {
      text: (d) => send("text", d), fix: (t) => send("fix", t), action: (a) => send("action", a), support: (k) => send("support", k),
    }, abort.signal, zoneOf(req), { photos, hint, voice, mode: await db.conversationMode(user._id, conv) });
    if (crisis) meta.support ??= "crisis";
    if (!await alive()) return;
    let saved: string | null = null;
    // Ktoś mógł w trakcie pisania usunąć konto albo tę rozmowę, wtedy nic po sobie nie zostawiamy.
    if ((answer || meta.actions?.length || meta.support) && await db.ownsConversation(user._id, conv)) saved = await db.addMessage(user._id, conv, "assistant", answer || "Gotowe.", meta);
    else await undo();
    send("done", saved);
  } catch (e) {
    if (!(e instanceof ChatFailure)) console.error(e);
    await undo().catch(console.error);
    send("error", e instanceof ChatFailure ? e.message : "Coś poszło nie tak. Spróbuj ponownie.");
  } finally {
    await release();
    res.end();
  }
});

api.put("/conversations/:id/mode", async (req, res) => {
  const mode = z.enum(MODE_IDS).nullable().safeParse(req.body?.mode);
  if (!mode.success) return bad(res, "Nie ma takiego trybu.");
  if (!await db.setConversationMode(req.user._id, req.params.id, mode.data)) return bad(res, "Nie ma takiej rozmowy.", 404);
  res.json({ ok: true });
});
const Ticks = z.object({ block: z.number().int().min(0).max(20), picked: z.array(z.number().int().min(-1).max(30)).max(40) });
api.put("/messages/:id/ticks", async (req, res) => {
  const p = Ticks.safeParse(req.body);
  if (!p.success) return bad(res, "Nieprawidłowe dane.");
  if (!await db.saveTicks(req.user._id, req.params.id, p.data.block, p.data.picked)) return bad(res, "Nie ma już tej wiadomości.", 404);
  res.json({ ok: true });
});

// ---------- informacje ----------
api.get("/summary", async (req, res) => { res.json(await db.getSummary(req.user._id)); });
api.patch("/facts/:id", async (req, res) => {
  const v = z.string().trim().min(1).max(400).safeParse(req.body?.value);
  if (!v.success) return bad(res, "Wpisz treść notatki.");
  if (!await db.editFact(req.user._id, req.params.id, v.data)) return bad(res, "Nie ma takiej notatki.", 404);
  res.json({ ok: true });
});
api.delete("/facts/:id", async (req, res) => { await db.deleteFact(req.user._id, req.params.id); res.json({ ok: true }); });
api.delete("/people/:id", async (req, res) => { await db.deletePerson(req.user._id, req.params.id); res.json({ ok: true }); });

// ---------- zdrowie (tylko konta kobiet, które chcą tej zakładki) ----------
const health = express.Router();
health.use((req, res, next) => { if (db.hasHealth(req.user)) next(); else bad(res, "Ta zakładka nie jest dostępna.", 403); });
const snapshot = async (uid: string) => ({ periods: await db.listPeriods(uid), logs: await db.listLogs(uid) });
health.get("/", async (req, res) => { res.json(await snapshot(req.user._id)); });
health.post("/period", async (req, res) => {
  const p = z.object({ action: z.enum(["start", "end", "remove"]), date: z.string().refine(isDate) }).safeParse(req.body);
  if (!p.success) return bad(res, "Nieprawidłowa data.");
  const { action, date } = p.data;
  if (action === "start") await db.startPeriod(req.user._id, date, localToday(req));
  else if (action === "end") await db.endPeriod(req.user._id, date, localToday(req));
  else await db.removePeriod(req.user._id, date);
  res.json(await snapshot(req.user._id));
});
const LogBody = z.object({
  tags: z.unknown(), note: z.string().trim().max(1000),
  temperature: z.number().min(34, "Sprawdź temperaturę.").max(43, "Sprawdź temperaturę.").nullable(),
  weight: z.number().min(20, "Sprawdź wagę.").max(400, "Sprawdź wagę.").nullable(),
});
health.put("/log/:date", async (req, res) => {
  const { date } = req.params;
  if (!past(date, localToday(req))) return bad(res, "Nie można pisać w dzienniku z przyszłą datą.");
  const p = LogBody.safeParse(req.body);
  if (!p.success) return bad(res, firstIssue(p.error));
  await db.saveLog(req.user._id, { ...p.data, date, tags: cleanTags(p.data.tags, !db.isMinor(req.user)) });
  res.json(await snapshot(req.user._id));
});
// Plik z Flo czyta przeglądarka, tutaj trafiają tylko znalezione daty i objawy.
const ImportBody = z.object({
  periods: z.array(z.object({ start: z.string(), end: z.string().nullable() })).max(1000),
  logs: z.array(LogBody.extend({ date: z.string() })).max(10_000),
});
health.post("/import", async (req, res) => {
  const p = ImportBody.safeParse(req.body), today = localToday(req);
  if (!p.success) return bad(res, "Nie udało się odczytać danych z pliku.");
  const { periods, logs } = p.data;
  if (periods.some((x) => !past(x.start, today) || (x.end != null && (!past(x.end, today) || x.end < x.start))) || logs.some((l) => !past(l.date, today))) return bad(res, "Nieprawidłowa data.");
  const added = await db.importHealth(req.user._id, periods, logs.map((l) => ({ ...l, tags: cleanTags(l.tags, !db.isMinor(req.user)) })));
  res.json({ added, ...await snapshot(req.user._id) });
});
api.use("/health", health);
api.use((_req, res) => bad(res, "Nie znaleziono.", 404));

app.use("/api", (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof db.HealthError || err instanceof PlanError) return bad(res, err.message);
  const status = (err as { status?: number }).status ?? 500;
  if (status >= 500) console.error(err);
  bad(res, status === 413 ? "To za duży plik lub wiadomość." : status < 500 ? "Nieprawidłowe dane." : "Błąd serwera. Spróbuj ponownie.", status);
});
