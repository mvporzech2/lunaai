import { createHash } from "node:crypto";
import { MongoClient, ObjectId, type Collection, type CreateIndexesOptions, type Db, type Document } from "mongodb";
import type { Category, ChatMeta, Conversation, Gender, Me, Message, Person, Relationship, Summary } from "../shared/types.ts";
import { addDays, diffDays, type Period } from "../shared/cycle.ts";
import type { DayLog } from "../shared/log.ts";
import { STYLE, type Style } from "../shared/keep.ts";
import type { Mode } from "../shared/modes.ts";
import type { Block } from "../shared/admin.ts";
import { ADMIN } from "./config.ts";
import { petName, seasonOf, wearNow, type Progress, type Wear } from "../shared/wardrobe.ts";

// ---------- kolekcje ----------
export type User = {
  _id: string; google_sub: string; email: string; picture: string | null; name: string; gender: Gender | null;
  age: number | null; age_set_at: Date | null; height: number | null; relationship: Relationship | null;
  health_tab: boolean; teen_flag: boolean; parent_consent: boolean; consent_at: Date | null; created_at: Date;
  chat_lock?: { id: string; until: Date };
  pin?: { salt: string; hash: string; /** Ile pól pokazać na ekranie blokady. Starsze PIN-y dostają to przy pierwszym odblokowaniu. */ size?: number; fails: number; until: Date | null };
  pin_reset?: { hash: string; until: Date; sent_at: Date };
  /** Blokada z panelu administratora. until: null to blokada na stałe. */ blocked?: { until: Date | null; reason: string; at: Date };
  push_details?: boolean; reminded_on?: string;
  style?: Style; wear?: Wear; /** Rekordy, dzięki którym zdobyte rzeczy z garderoby nie znikają. */ earned?: Partial<Progress>;
  /** Aksolotl: imię nadane przez właściciela oraz serduszka, czyli więź. */ pet_name?: string; bond?: { n: number; day: string; today: number };
};
type Owned = { _id: string; user_id: string };
export type SessionDoc = { _id: string; user_id: string; expires_at: Date; unlocked_until?: Date; /** Do kiedy otwarty jest panel administratora. */ admin_until?: Date; challenge?: string };
type ConversationDoc = Owned & { title: string; updated_at: Date; mode?: Mode };
type MessageDoc = Owned & { conversation_id: string; role: "user" | "assistant"; content: string; meta: ChatMeta; created_at: Date };
type UsageDoc = { _id: string; user_id: string; count: number; expires_at: Date };
type PersonDoc = Owned & { key: string; name: string; relation: string; summary: string };
type FactDoc = Owned & { person_id: string | null; key: string; category: Category; label: string; value: string; updated_at: Date };
type PeriodDoc = Owned & { start: string; end: string | null };
type LogDoc = Owned & DayLog;

let client: MongoClient | undefined, database: Db;
/** Kolekcja dla modułów poza tym plikiem. Nowa kolekcja z danymi osoby musi trafić też na listę OWNED. */
export const collection = <T extends Document>(name: string) => database.collection<T>(name);
export const OWNED = ["conversations", "messages", "usage", "people", "facts", "periods", "day_logs", "moods", "dates", "follow_ups", "weeks", "push", "passkeys", "goals", "photos", "courses", "course_log", "learn_progress", "learn_stats", "letters", "favorites", "team_members", "plans", "bottles"];
let users: Collection<User>, sessions: Collection<SessionDoc>, conversations: Collection<ConversationDoc>, messages: Collection<MessageDoc>,
  usage: Collection<UsageDoc>, people: Collection<PersonDoc>, facts: Collection<FactDoc>, periods: Collection<PeriodDoc>, logs: Collection<LogDoc>;

const UNIQUE = { unique: true }, EXPIRES = { expireAfterSeconds: 0 };
const INDEXES: [string, Record<string, 1 | -1>, CreateIndexesOptions?][] = [
  ["users", { google_sub: 1 }, UNIQUE], ["users", { "pin_reset.hash": 1 }, { sparse: true }],
  ["sessions", { expires_at: 1 }, EXPIRES], ["sessions", { user_id: 1 }],
  ["conversations", { user_id: 1, updated_at: -1 }],
  ["messages", { conversation_id: 1, _id: 1 }], ["messages", { user_id: 1 }],
  ["usage", { expires_at: 1 }, EXPIRES], ["usage", { user_id: 1 }],
  ["people", { user_id: 1, key: 1 }, UNIQUE],
  ["facts", { user_id: 1, person_id: 1, key: 1 }, UNIQUE],
  ["periods", { user_id: 1, start: 1 }, UNIQUE],
  ["day_logs", { user_id: 1, date: 1 }, UNIQUE],
  ["moods", { user_id: 1, date: 1 }, UNIQUE],
  ["dates", { user_id: 1, key: 1 }, UNIQUE],
  ["follow_ups", { user_id: 1, key: 1 }, UNIQUE],
  ["weeks", { user_id: 1, week: 1 }, UNIQUE],
  ["users", { created_at: -1 }], ["admin_log", { expires_at: 1 }, EXPIRES], ["courses", { status: 1, next_at: 1 }], ["push", { user_id: 1 }], ["passkeys", { user_id: 1 }], ["goals", { user_id: 1 }], ["learn_stats", { user_id: 1 }], ["letters", { user_id: 1, open_on: 1 }],
  ["favorites", { user_id: 1, message_id: 1 }, UNIQUE], ["plans", { user_id: 1, key: 1 }, UNIQUE], ["bottles", { user_id: 1, sent_at: -1 }], ["bottles", { expires_at: 1 }, EXPIRES],
  ["team_members", { team: 1, seat: 1 }, UNIQUE], ["team_members", { team: 1, nick: 1 }, UNIQUE], ["teams", { expires_at: 1 }, EXPIRES],
  // Zdjęcia, kursy i ich postępy MongoDB kasuje sama po terminie.
  ...["photos", "courses", "course_log", "learn_progress", "team_members"].flatMap((name): [string, Record<string, 1>, CreateIndexesOptions?][] => [[name, { user_id: 1 }], [name, { expires_at: 1 }, EXPIRES]]),
];

/** Łączy z bazą i zakłada indeksy. Kolekcje MongoDB tworzy sam przy pierwszym zapisie. */
export async function connect(uri: string, name = process.env.MONGODB_DB || "luna", { maxIdleTimeMS, onClient }: { maxIdleTimeMS?: number; onClient?: (c: MongoClient) => void } = {}) {
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, ignoreUndefined: true, ...(maxIdleTimeMS && { maxIdleTimeMS }) });
  onClient?.(client);
  await client.connect();
  const db = (database = client.db(name));
  users = db.collection("users"); sessions = db.collection("sessions"); conversations = db.collection("conversations");
  messages = db.collection("messages"); usage = db.collection("usage"); people = db.collection("people");
  facts = db.collection("facts"); periods = db.collection("periods"); logs = db.collection("day_logs");
  // Sprawdzanie wszystkich indeksów przy każdym starcie opóźniało pierwsze żądanie, więc robimy to tylko po zmianie ich listy.
  const mark = createHash("sha256").update(JSON.stringify(INDEXES)).digest("hex").slice(0, 16), setup = db.collection<{ _id: string; mark: string }>("setup");
  if ((await setup.findOne({ _id: "indexes" }))?.mark === mark) return;
  await Promise.all(INDEXES.map(([name, keys, options]) => db.collection(name).createIndex(keys, options)));
  await setup.updateOne({ _id: "indexes" }, { $set: { mark } }, { upsert: true });
}
export const close = async () => { await client?.close(); };
// ObjectId rośnie z czasem, więc sortowanie po _id daje kolejność dodania.
const newId = () => new ObjectId().toHexString();
const fold = (s: string) => s.trim().toLocaleLowerCase("pl");

// ---------- użytkownicy i sesje ----------
/** Podany wiek rośnie z czasem, żeby 17-latek nie został nim na zawsze. */
export function currentAge(u: Pick<User, "age" | "age_set_at">): number | null {
  if (u.age == null || !u.age_set_at) return u.age;
  const from = u.age_set_at, now = new Date();
  let years = now.getFullYear() - from.getFullYear();
  if (now.getMonth() < from.getMonth() || (now.getMonth() === from.getMonth() && now.getDate() < from.getDate())) years--;
  return u.age + Math.max(0, years);
}
/** Brak wieku albo sygnał niepełnoletności = tryb ochronny. */
export const isMinor = (u: User) => u.teen_flag || (currentAge(u) ?? 0) < 18;
/** Zakładka Zdrowie: tylko konta kobiet, i tylko gdy ją wybrały. */
export const hasHealth = (u: User) => u.gender === "female" && u.health_tab;
/** Adres pochodzi z Google przy logowaniu i w aplikacji nie da się go zmienić, także z panelu. */
export const isAdmin = (u: User) => !!u.email && createHash("sha256").update(u.email.trim().toLowerCase()).digest("hex") === ADMIN;
/** Trwająca blokada konta albo null. */
export const blockOf = (u: User): Block | null => (u.blocked && (!u.blocked.until || u.blocked.until > new Date()) ? { until: u.blocked.until?.toISOString() ?? null, reason: u.blocked.reason } : null);
const petOf = (u: User) => { const wear = wearNow(u.wear ?? {}, seasonOf(new Date().toISOString())); return { wear, pet: { name: petName(u.pet_name, wear), bond: u.bond?.n ?? 0 } }; };
export const toMe = (u: User): Me => ({
  email: u.email, picture: u.picture, onboarded: !!u.consent_at, name: u.name, gender: u.gender, age: currentAge(u),
  height: u.height, relationship: u.relationship, minor: isMinor(u), hasHealth: hasHealth(u),
  pin: !!u.pin, pushDetails: !!u.push_details, style: { ...STYLE, ...u.style }, ...petOf(u), ...(isAdmin(u) && { admin: true }),
});

export async function getUser(id: string): Promise<User> {
  const u = await users.findOne({ _id: id });
  if (!u) throw new Error("Nie ma takiego konta.");
  return u;
}
export async function upsertUser(sub: string, email: string, picture: string | null, name: string): Promise<User> {
  return (await users.findOneAndUpdate({ google_sub: sub }, {
    $set: { email, picture },
    $setOnInsert: {
      _id: newId(), name, gender: null, age: null, age_set_at: null, height: null, relationship: null,
      health_tab: false, teen_flag: false, parent_consent: false, consent_at: null, created_at: new Date(),
    },
  }, { upsert: true, returnDocument: "after" }))!;
}
type Profile = { name: string; gender: Gender; height: number; relationship: Relationship };
/** false: profil uzupełniło już równoległe zapytanie. Bez tego warunku dałoby się w ten sposób zmienić wiek. */
export async function saveOnboarding(id: string, p: Profile & { age: number; wear?: Wear; petName?: string; healthTab: boolean; parentConsent: boolean }) {
  const now = new Date();
  const saved = await users.updateOne({ _id: id, consent_at: null }, { $set: {
    name: p.name, gender: p.gender, height: p.height, relationship: p.relationship, wear: p.wear ?? {}, ...(p.petName && { pet_name: p.petName }), age: p.age, age_set_at: now,
    health_tab: p.healthTab, parent_consent: p.parentConsent, consent_at: now,
  } });
  return saved.matchedCount > 0;
}
export async function updateProfile(id: string, p: Partial<Profile> & { healthTab?: boolean }) {
  const { healthTab, ...rest } = p;
  const set = Object.fromEntries(Object.entries({ ...rest, health_tab: healthTab }).filter(([, v]) => v !== undefined));
  if (Object.keys(set).length) await users.updateOne({ _id: id }, { $set: set });
}
/** Nowa odmiana albo imię aksolotla. Wartości muszą być już sprawdzone. */
export async function updatePet(id: string, p: { color?: Wear["color"]; name?: string }) {
  const set = { ...(p.color && { "wear.color": p.color, "wear.pattern": "wlasny", "wear.gills": "wlasne", "wear.eyes": "wlasne" }), ...(p.name && { pet_name: p.name }) };
  if (Object.keys(set).length) await users.updateOne({ _id: id }, { $set: set as Partial<User> });
}
export const setTeenFlag = (id: string) => users.updateOne({ _id: id }, { $set: { teen_flag: true } });
export const adminSetAge = async (who: { email: string } | { _id: string }, age: number) =>
  (await users.updateMany(who, { $set: { age, age_set_at: new Date(), teen_flag: false } })).matchedCount;
// Jedna odpowiedź naraz na osobę. Blokada jest w bazie, więc działa też między instancjami serwera,
// a termin ważności zwalnia ją, gdyby instancja padła w trakcie. Musi być dłuższy niż maxDuration w vercel.json.
const LOCK_MS = 320_000;
export async function lockChat(uid: string, waitMs: number): Promise<string | null> {
  const id = newId(), deadline = Date.now() + waitMs;
  for (;;) {
    const now = new Date();
    const r = await users.updateOne({ _id: uid, $or: [{ chat_lock: { $exists: false } }, { "chat_lock.until": { $lt: now } }] }, { $set: { chat_lock: { id, until: new Date(now.getTime() + LOCK_MS) } } });
    if (r.modifiedCount) return id;
    if (Date.now() >= deadline) return null;
    await new Promise((done) => setTimeout(done, 250));
  }
}
export async function unlockChat(uid: string, id: string) { await users.updateOne({ _id: uid, "chat_lock.id": id }, { $unset: { chat_lock: "" } }); }
/** Konto kasujemy na końcu: po przerwanym usuwaniu można je ponowić. */
export async function deleteUser(id: string) {
  const own = { user_id: id }, teams = await database.collection<{ team: string }>("team_members").distinct("team", own);
  await Promise.all(OWNED.map((name) => database.collection(name).deleteMany(own)));
  // Zaproszenie ma kopię kursu, więc bez ostatniej osoby też znika.
  const busy = await database.collection<{ team: string }>("team_members").distinct("team", { team: { $in: teams } });
  await database.collection<{ _id: string }>("teams").deleteMany({ _id: { $in: teams.filter((t) => !busy.includes(t)) } });
  await users.deleteOne({ _id: id });
  await sessions.deleteMany(own);
  // Zapytanie, które trwało w trakcie usuwania, mogło jeszcze coś dopisać.
  await Promise.all(OWNED.map((name) => database.collection(name).deleteMany(own)));
}

/** Model odpowiada długo. Przed zapisem sprawdzamy, czy konta w tym czasie nie usunięto. */
export const stillHere = async (id: string) => !!(await users.findOne({ _id: id }, { projection: { _id: 1 } }));

export const createSession = (hash: string, userId: string, expires: number) =>
  sessions.insertOne({ _id: hash, user_id: userId, expires_at: new Date(expires) });
export async function openSession(hash: string): Promise<{ session: SessionDoc; user: User } | null> {
  const session = await sessions.findOne({ _id: hash, expires_at: { $gt: new Date() } });
  const user = session && await users.findOne({ _id: session.user_id });
  return user ? { session, user } : null;
}
export const deleteSession = (hash: string) => sessions.deleteOne({ _id: hash });

// ---------- rozmowy ----------
export const listConversations = async (uid: string): Promise<Conversation[]> =>
  (await conversations.find({ user_id: uid }).sort({ updated_at: -1 }).toArray()).map((c) => ({ id: c._id, title: c.title, updated_at: c.updated_at.toISOString(), ...(c.mode && { mode: c.mode }) }));
export const ownsConversation = async (uid: string, id: string) => !!(await conversations.findOne({ _id: id, user_id: uid }));
export const conversationMode = async (uid: string, id: string) => (await conversations.findOne({ _id: id, user_id: uid }))?.mode;
export const setConversationMode = async (uid: string, id: string, mode: Mode | null) => (await conversations.updateOne({ _id: id, user_id: uid }, mode ? { $set: { mode } } : { $unset: { mode: "" } })).matchedCount > 0;
/** Odhaczone punkty listy i odpowiedzi z quizu zostają przy wiadomości. */
export const saveTicks = async (uid: string, message: string, block: number, picked: number[]) =>
  (await messages.updateOne({ _id: message, user_id: uid, role: "assistant" }, { $set: { [`meta.ticks.${block}`]: picked } })).matchedCount > 0;
export async function createConversation(uid: string, title: string, mode?: Mode) {
  const _id = newId();
  await conversations.insertOne({ _id, user_id: uid, title, updated_at: new Date(), ...(mode && { mode }) });
  return _id;
}
export async function deleteConversation(uid: string, id: string) {
  await messages.deleteMany({ conversation_id: id, user_id: uid });
  await database.collection("photos").deleteMany({ conversation_id: id, user_id: uid });
  await conversations.deleteOne({ _id: id, user_id: uid });
}
/** Bez limitu zwraca całą rozmowę, z limitem tylko jej koniec. */
export async function listMessages(uid: string, conv: string, limit = 0): Promise<Message[]> {
  const list = await messages.find({ conversation_id: conv, user_id: uid }).sort({ _id: -1 }).limit(limit).toArray();
  return list.reverse().map((m) => ({ id: m._id, role: m.role, content: m.content, meta: m.meta }));
}
/** Wszystkie wiadomości naraz, z podziałem na rozmowy. Do pobrania danych. */
export async function allMessages(uid: string): Promise<Map<string, Message[]>> {
  const out = new Map<string, Message[]>();
  for await (const m of messages.find({ user_id: uid }).sort({ _id: 1 })) {
    const list = out.get(m.conversation_id) ?? [];
    list.push({ id: m._id, role: m.role, content: m.content, meta: m.meta });
    out.set(m.conversation_id, list);
  }
  return out;
}
export async function addMessage(uid: string, conv: string, role: "user" | "assistant", content: string, meta: ChatMeta = {}) {
  const _id = newId(), now = new Date();
  await messages.insertOne({ _id, user_id: uid, conversation_id: conv, role, content, meta, created_at: now });
  await conversations.updateOne({ _id: conv }, { $set: { updated_at: now } });
  return _id;
}
export async function dropMessage(id: string, conv: string) {
  await messages.deleteOne({ _id: id });
  if (!(await messages.findOne({ conversation_id: conv }))) await conversations.deleteOne({ _id: conv });
}
/** Zlicza wiadomość; zwraca false po przekroczeniu dobowego limitu. */
export async function countMessage(uid: string, limit: number, owner = uid): Promise<boolean> {
  // Limit wraca o polskiej północy, a nie o pierwszej lub drugiej w nocy.
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  const row = await usage.findOneAndUpdate({ _id: `${uid}:${day}` },
    { $inc: { count: 1 }, $setOnInsert: { user_id: owner, expires_at: new Date(Date.now() + 2 * 86_400_000) } }, { upsert: true, returnDocument: "after" });
  return row!.count <= limit;
}

// ---------- notatki ----------
export async function getSummary(uid: string): Promise<Summary> {
  const [f, p] = await Promise.all([
    facts.find({ user_id: uid }).sort({ _id: 1 }).toArray(), people.find({ user_id: uid }).sort({ _id: 1 }).toArray(),
  ]);
  const of = (person: string | null) => f.filter((x) => x.person_id === person)
    .map((x) => ({ id: x._id, category: x.category, label: x.label, value: x.value }));
  return { facts: of(null), people: p.map((x): Person => ({ id: x._id, name: x.name, relation: x.relation, summary: x.summary, facts: of(x._id) })) };
}
export const findPerson = (uid: string, name: string) => people.findOne({ user_id: uid, key: fold(name) });
export async function savePerson(uid: string, p: { name: string; relation: string; summary?: string; previousName?: string }) {
  const old = (await findPerson(uid, p.name)) ?? (p.previousName ? await findPerson(uid, p.previousName) : null);
  const set = { key: fold(p.name), name: p.name, relation: p.relation };
  if (old) await people.updateOne({ _id: old._id }, { $set: p.summary === undefined ? set : { ...set, summary: p.summary } });
  else await people.insertOne({ _id: newId(), user_id: uid, ...set, summary: p.summary ?? "" });
}
export async function saveFact(uid: string, f: { personId: string | null; category: Category; label: string; value: string }) {
  await facts.updateOne({ user_id: uid, person_id: f.personId, key: fold(f.label) },
    { $set: { category: f.category, value: f.value, updated_at: new Date() }, $setOnInsert: { _id: newId(), label: f.label } }, { upsert: true });
}
export const forgetFact = async (uid: string, personId: string | null, label: string) =>
  (await facts.deleteOne({ user_id: uid, person_id: personId, key: fold(label) })).deletedCount > 0;
export const editFact = async (uid: string, id: string, value: string) =>
  (await facts.updateOne({ _id: id, user_id: uid }, { $set: { value, updated_at: new Date() } })).matchedCount > 0;
export const deleteFact = (uid: string, id: string) => facts.deleteOne({ _id: id, user_id: uid });
export async function deletePerson(uid: string, id: string) {
  await facts.deleteMany({ user_id: uid, person_id: id });
  return (await people.deleteOne({ _id: id, user_id: uid })).deletedCount > 0;
}

// ---------- zdrowie ----------
export const listPeriods = async (uid: string): Promise<Period[]> =>
  (await periods.find({ user_id: uid }).sort({ start: 1 }).toArray()).map((p) => ({ id: p._id, start: p.start, end: p.end }));
export class HealthError extends Error {}

export async function startPeriod(uid: string, date: string, today: string) {
  if (date > today) throw new HealthError("Nie można zapisać okresu z przyszłą datą.");
  if (date < addDays(today, -3650)) throw new HealthError("Ta data jest zbyt odległa.");
  // Początek blisko istniejącego wpisu to poprawka daty, nie nowy okres.
  const near = (await listPeriods(uid)).filter((p) => Math.abs(diffDays(p.start, date)) <= 10)
    .sort((a, b) => Math.abs(diffDays(a.start, date)) - Math.abs(diffDays(b.start, date)))[0];
  if (near) await periods.updateOne({ _id: near.id }, { $set: { start: date, end: near.end && near.end >= date ? near.end : null } });
  else await periods.insertOne({ _id: newId(), user_id: uid, start: date, end: null });
}
const periodAt = async (uid: string, date: string) => (await listPeriods(uid)).filter((x) => x.start <= date && diffDays(date, x.start) <= 14).at(-1);
export async function endPeriod(uid: string, date: string, today: string) {
  if (date > today) throw new HealthError("Nie można zakończyć okresu w przyszłości.");
  const p = await periodAt(uid, date);
  if (!p) throw new HealthError("Najpierw zaznacz, kiedy ten okres się zaczął.");
  await periods.updateOne({ _id: p.id }, { $set: { end: date } });
}
export async function removePeriod(uid: string, date: string): Promise<boolean> {
  const p = await periodAt(uid, date);
  return !!p && (await periods.deleteOne({ _id: p.id })).deletedCount > 0;
}
const toLog = (l: LogDoc): DayLog => ({ date: l.date, tags: l.tags, note: l.note, temperature: l.temperature, weight: l.weight });
export const listLogs = async (uid: string) => (await logs.find({ user_id: uid }).sort({ date: 1 }).toArray()).map(toLog);
export async function getLog(uid: string, date: string): Promise<DayLog> {
  const l = await logs.findOne({ user_id: uid, date });
  return l ? toLog(l) : { date, tags: {}, note: "", temperature: null, weight: null };
}
export async function saveLog(uid: string, { date, tags, note, temperature, weight }: DayLog) {
  if (!Object.keys(tags).length && !note && temperature == null && weight == null) { await logs.deleteOne({ user_id: uid, date }); return; }
  await logs.updateOne({ user_id: uid, date }, { $set: { tags, note, temperature, weight }, $setOnInsert: { _id: newId() } }, { upsert: true });
}
/** Dodaje tylko brakujące wpisy, więc przerwany import można bezpiecznie powtórzyć. */
export async function importHealth(uid: string, found: { start: string; end: string | null }[], days: DayLog[]) {
  // Listy rosną w trakcie, więc powtórki w samym pliku też odpadają.
  const starts = (await listPeriods(uid)).map((p) => p.start), existing = new Set((await listLogs(uid)).map((l) => l.date));
  const freshPeriods = found.filter((p) => !starts.some((s) => Math.abs(diffDays(s, p.start)) <= 10) && starts.push(p.start));
  const freshLogs = days.filter((l) => !existing.has(l.date) && existing.add(l.date));
  if (freshPeriods.length) await periods.insertMany(freshPeriods.map((p) => ({ _id: newId(), user_id: uid, start: p.start, end: p.end })));
  if (freshLogs.length) await logs.insertMany(freshLogs.map((l) => ({ _id: newId(), user_id: uid, ...l })));
  return { periods: freshPeriods.length, logs: freshLogs.length };
}
