// „Rok z Luną”: same liczby z bazy, bez pytania modelu, więc nic nie wychodzi poza aplikację.
import type { Request, Router } from "express";
import { PROD } from "./config.ts";
import { collection, type User } from "./db.ts";
import { listMoods } from "./life.ts";
import { listGoals } from "./extras.ts";
import { safeZone } from "./zegar.ts";
import { FACTORS, moodAverage, moodEffects } from "../shared/life.ts";
import { longestRow, yearOpen, type YearStory } from "../shared/year.ts";

/** Do sprawdzania u siebie: YEAR_PREVIEW=2027 pokazuje podsumowanie przed czasem. Na produkcji nie działa. */
export const openYear = (today: string) => (!PROD && Number(process.env.YEAR_PREVIEW)) || yearOpen(today);

export async function yearOf(u: User, year: number, zone: string): Promise<YearStory> {
  const uid = u._id, inYear = (d: string) => d.startsWith(`${year}-`), first = Date.UTC(year, 0, 1), after = Date.UTC(year + 1, 0, 1), at = { $gte: new Date(first - 864e5), $lt: new Date(after + 864e5) };
  const [talks, moods, goals, stats, letters, favorites] = await Promise.all([
    collection("messages").aggregate<{ _id: { day: string; hour: number }; n: number }>([
      { $match: { user_id: uid, role: "user", created_at: at } },
      { $group: { _id: { day: { $dateToString: { date: "$created_at", format: "%Y-%m-%d", timezone: zone } }, hour: { $hour: { date: "$created_at", timezone: zone } } }, n: { $sum: 1 } } },
    ]).toArray(),
    listMoods(uid, `${year}-01-01`), listGoals(uid), collection<{ _id: string; years?: Record<string, { lessons: number; xp: number }> }>("learn_stats").findOne({ _id: uid }),
    collection("letters").countDocuments({ user_id: uid, written: { $regex: `^${year}-` } }), collection("favorites").countDocuments({ user_id: uid, saved_at: { $gte: new Date(first), $lt: new Date(after) } }),
  ]);
  const said = talks.filter((t) => inYear(t._id.day)), days = said.map((t) => t._id.day), parts = { rano: 0, "w ciągu dnia": 0, wieczorem: 0, nocą: 0 };
  for (const { _id: { hour: h }, n } of said) parts[h >= 5 && h < 11 ? "rano" : h >= 11 && h < 18 ? "w ciągu dnia" : h >= 18 && h < 23 ? "wieczorem" : "nocą"] += n;
  const own = moods.filter((m) => inYear(m.date)), months = Array.from({ length: 12 }, (_, i) => own.filter((m) => Number(m.date.slice(5, 7)) === i + 1));
  const best = months.map((l, i) => ({ month: i + 1, average: moodAverage(l) ?? 0, n: l.length })).filter((m) => m.n >= 3).sort((a, b) => b.average - a.average)[0];
  const often = [5, 4, 3, 2, 1].map((s) => ({ s, n: own.filter((m) => m.score === s).length })).sort((a, b) => b.n - a.n)[0].s, helps = moodEffects(own).find((e) => e.diff > 0);
  const aims = goals.map((g) => ({ title: g.title, n: g.days.filter(inYear).length })).filter((g) => g.n).sort((a, b) => b.n - a.n), learned = stats?.years?.[year];
  return {
    year, messages: said.reduce((n, t) => n + t.n, 0), days: new Set(days).size, row: longestRow(days), part: said.length ? (Object.entries(parts).sort((a, b) => b[1] - a[1])[0][0] as YearStory["part"]) : null,
    mood: own.length ? { count: own.length, often, best: best ? { month: best.month, average: best.average } : null, helps: helps ? FACTORS[helps.factor] : null, months: months.map((l) => moodAverage(l)) } : null,
    goals: aims.length ? { days: aims.reduce((n, g) => n + g.n, 0), top: aims[0].title } : null, learn: learned?.lessons ? { lessons: learned.lessons, drops: learned.xp } : null, letters, favorites,
  };
}
export function yearRoutes(r: Router, today: (req: Request) => string) {
  r.get("/year", async (req, res) => {
    const year = openYear(today(req));
    if (!year) { res.status(404).json({ error: "Rok z Luną pojawi się 20 grudnia." }); return; }
    res.json(await yearOf(req.user, year, safeZone(req.get("x-zone"))));
  });
}
