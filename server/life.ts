// Baza dla nastroju, dat, planów i podsumowań.
import { ObjectId } from "mongodb";
import { collection, getSummary, hasHealth, listPeriods, type User } from "./db.ts";
import { lettersReady } from "./keep.ts";
import { listPlans, PlanError } from "./plans.ts";
import { yearOpen } from "../shared/year.ts";
import { addDays, analyze } from "../shared/cycle.ts";
import { moodAverage, todayCards, weekStart, type Card, type FollowUp, type ImportantDate, type Mood, type Today, type Week } from "../shared/life.ts";

type Owned = { _id: string; user_id: string };
type MoodDoc = Owned & Mood;
type DateDoc = Owned & Omit<ImportantDate, "id"> & { key: string };
type FollowDoc = Owned & Omit<FollowUp, "id"> & { key: string };
type WeekDoc = Owned & Week;
const moods = () => collection<MoodDoc>("moods"), dates = () => collection<DateDoc>("dates");
const follows = () => collection<FollowDoc>("follow_ups"), weeks = () => collection<WeekDoc>("weeks");
const newId = () => new ObjectId().toHexString();
const DATES_MAX = 200;
const fold = (s: string) => s.trim().toLocaleLowerCase("pl");

const toMood = ({ date, score, factors, note }: MoodDoc): Mood => ({ date, score, factors, note });
export const listMoods = async (uid: string, from = "0000") => (await moods().find({ user_id: uid, date: { $gte: from } }).sort({ date: 1 }).toArray()).map(toMood);
export async function saveMood(uid: string, { date, ...m }: Mood) {
  await moods().updateOne({ user_id: uid, date }, { $set: m, $setOnInsert: { _id: newId() } }, { upsert: true });
}
export const deleteMood = (uid: string, date: string) => moods().deleteOne({ user_id: uid, date });

export const listDates = async (uid: string): Promise<ImportantDate[]> =>
  (await dates().find({ user_id: uid }).sort({ month: 1, day: 1 }).toArray()).map((d) => ({ id: d._id, kind: d.kind, who: d.who, month: d.month, day: d.day, year: d.year }));
/** Ten sam rodzaj i osoba to poprawka daty, nie druga data. Nieznany rok nie kasuje znanego. */
export async function saveDate(uid: string, { who, kind, year, ...d }: Omit<ImportantDate, "id">) {
  const key = `${kind}:${fold(who)}`;
  if (await dates().countDocuments({ user_id: uid }) >= DATES_MAX && !await dates().findOne({ user_id: uid, key })) throw new PlanError(`Mieści się tu ${DATES_MAX} ważnych dat. Usuń którąś, żeby dodać nową.`);
  await dates().updateOne({ user_id: uid, key },
    { $set: { ...d, who, kind, ...(year != null && { year }) }, $setOnInsert: { _id: newId(), ...(year == null && { year: null }) } }, { upsert: true });
}
export const deleteDate = (uid: string, id: string) => dates().deleteOne({ _id: id, user_id: uid });

const MAX_FOLLOW_UPS = 40;
export const listFollowUps = async (uid: string): Promise<FollowUp[]> =>
  (await follows().find({ user_id: uid }).sort({ date: 1 }).toArray()).map((f) => ({ id: f._id, kind: f.kind, title: f.title, question: f.question, date: f.date }));
export async function saveFollowUp(uid: string, f: Omit<FollowUp, "id">, today: string) {
  await follows().deleteMany({ user_id: uid, date: { $lt: addDays(today, -8) } });
  if (await follows().countDocuments({ user_id: uid }) >= MAX_FOLLOW_UPS) throw new Error("Za dużo zaplanowanych spraw.");
  await follows().updateOne({ user_id: uid, key: fold(f.title) }, { $set: f, $setOnInsert: { _id: newId() } }, { upsert: true });
}
/** Zabiera sprawę z listy: drugie kliknięcie nie otworzy drugiej rozmowy. */
export const takeFollowUp = (uid: string, id: string) => follows().findOneAndDelete({ _id: id, user_id: uid });

export async function cardsFor(u: User, today: string): Promise<Card[]> {
  const [followUps, important, periods, letters, plans] = await Promise.all([listFollowUps(u._id), listDates(u._id), hasHealth(u) ? listPeriods(u._id) : [], lettersReady(u._id, today), listPlans(u._id)]);
  const c = analyze(periods, today).current;
  return todayCards({ today, followUps, dates: important, periodIn: c && !c.inPeriod && !c.late ? c.daysToNext : null, letters, year: yearOpen(today), plans });
}
export async function getToday(u: User, today: string): Promise<Today> {
  const [cards, mood] = await Promise.all([cardsFor(u, today), moods().findOne({ user_id: u._id, date: today })]);
  return { cards, mood: mood && toMood(mood) };
}

// ---------- podsumowanie tygodnia ----------
export const listWeeks = async (uid: string): Promise<Week[]> =>
  (await weeks().find({ user_id: uid }).sort({ week: -1 }).limit(52).toArray()).map(({ _id, user_id, ...w }) => w);
/** Wypowiedzi użytkownika z danego tygodnia. */
export async function weekMessages(uid: string, week: string): Promise<{ text: string; at: Date }[]> {
  const range = { $gte: new Date(week), $lt: new Date(addDays(week, 7)) };
  const list = await collection<Owned & { role: string; content: string; created_at: Date }>("messages")
    .find({ user_id: uid, role: "user", created_at: range }).sort({ _id: -1 }).limit(80).toArray();
  return list.reverse().map((m) => ({ text: m.content, at: m.created_at }));
}
export async function weekContext(uid: string, week: string) {
  const [said, all, { people }] = await Promise.all([weekMessages(uid, week), listMoods(uid, week), getSummary(uid)]);
  const mood = all.filter((m) => m.date < addDays(week, 7));
  return { said, mood, average: moodAverage(mood), people: people.map((p) => `${p.name} (${p.relation})`) };
}
export const saveWeek = (uid: string, w: Week) => weeks().updateOne({ user_id: uid, week: w.week }, { $set: w, $setOnInsert: { _id: newId() } }, { upsert: true });
export const currentWeek = weekStart;
