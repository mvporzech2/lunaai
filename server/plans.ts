// Plany i przypomnienia: zapis, trasy i dane dla Luny.
import { ObjectId } from "mongodb";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { collection } from "./db.ts";
import { tidy } from "./slownik.ts";
import { addDays, diffDays, isDate } from "../shared/cycle.ts";
import type { GoalIcon } from "../shared/goals.ts";
import { basicSteps, goodSteps, PLANS_MAX, STEPS_MAX, type Plan } from "../shared/plans.ts";

type Doc = Omit<Plan, "id"> & { _id: string; user_id: string; key: string };
const plans = () => collection<Doc>("plans");
const newId = () => new ObjectId().toHexString();
const fold = (s: string) => s.trim().toLocaleLowerCase("pl");
/** Komunikat, który może zobaczyć użytkownik. */
export class PlanError extends Error {}

export const listPlans = async (uid: string): Promise<Plan[]> =>
  (await plans().find({ user_id: uid }).sort({ date: 1, _id: 1 }).toArray()).map(({ _id, title, date, simple, steps }) => ({ id: _id, title, date, simple, steps }));

/** Ta sama nazwa to ten sam plan. Zmiana terminu układa kroki od nowa, a bez niej odhaczone kroki zostają. */
export async function savePlan(uid: string, p: { title: string; date: string; simple?: boolean; steps: { date: string; text: string }[] }, today: string): Promise<{ id: string; fresh: boolean }> {
  const ahead = diffDays(p.date, today), simple = !!p.simple, title = tidy(p.title.trim()).slice(0, 80);
  if (ahead < 0 || ahead > 400) throw new PlanError("Data musi być w przyszłości, najdalej za rok.");
  await plans().deleteMany({ user_id: uid, date: { $lt: addDays(today, -30) } });
  const key = `${simple ? "r" : "p"}:${fold(title)}`, old = await plans().findOne({ user_id: uid, key });
  if (old?.date === p.date) return { id: old._id, fresh: false };
  if (!old && await plans().countDocuments({ user_id: uid }) >= PLANS_MAX) throw new PlanError(`Masz już ${PLANS_MAX} planów. Usuń któryś, żeby dodać nowy.`);
  const good = goodSteps(p.steps.map((s) => ({ ...s, text: tidy(s.text) })), today, p.date);
  const steps = (good.length ? good : basicSteps(today, p.date)).map((s) => ({ id: newId(), ...s, done: false }));
  const saved = await plans().findOneAndUpdate({ user_id: uid, key }, { $set: { title, date: p.date, simple, steps }, $setOnInsert: { _id: newId() } }, { upsert: true, returnDocument: "after" });
  return { id: saved!._id, fresh: true };
}

const Body = z.object({ title: z.string().trim().min(1, "Nazwij swój plan.").max(80), date: z.string().refine(isDate, "Wybierz datę."), simple: z.boolean().default(false), steps: z.array(z.object({ date: z.string().refine(isDate), text: z.string().trim().min(1).max(140) })).max(STEPS_MAX).default([]) });
const StepBody = z.object({ text: z.string().trim().min(1, "Napisz, co jest do zrobienia.").max(140), date: z.string().refine(isDate, "Wybierz datę.") });
export function planRoutes(r: Router, today: (req: Request) => string) {
  const bad = (res: Response, error: string, status = 400) => { res.status(status).json({ error }); };
  const all = async (req: Request, res: Response) => { res.json(await listPlans(req.user._id)); };
  r.get("/plans", all);
  r.post("/plans", async (req, res) => {
    const p = Body.safeParse(req.body);
    if (!p.success) return bad(res, p.error.issues[0]?.message ?? "Sprawdź formularz.");
    try { await savePlan(req.user._id, p.data, today(req)); } catch (e) { if (e instanceof PlanError) return bad(res, e.message); throw e; }
    await all(req, res);
  });
  r.post("/plans/:id/steps", async (req, res) => {
    const p = StepBody.safeParse(req.body), own = { _id: req.params.id, user_id: req.user._id };
    if (!p.success) return bad(res, p.error.issues[0]?.message ?? "Sprawdź formularz.");
    const plan = await plans().findOne(own);
    if (!plan) return bad(res, "Nie ma już tego planu.", 404);
    // Dopisujemy sam krok, a nie całą listę, więc odhaczony w tej samej chwili inny krok nie wraca do niezrobionych.
    const added = await plans().updateOne({ ...own, [`steps.${STEPS_MAX * 2 - 1}`]: { $exists: false } }, { $push: { steps: { $each: [{ id: newId(), ...p.data, done: false }], $sort: { date: 1 } } } });
    if (!added.matchedCount) return bad(res, "Ten plan ma już bardzo dużo kroków.");
    await all(req, res);
  });
  r.put("/plans/:id/steps/:step", async (req, res) => {
    await plans().updateOne({ _id: req.params.id, user_id: req.user._id, "steps.id": req.params.step }, { $set: { "steps.$.done": req.body?.done === true } });
    await all(req, res);
  });
  r.delete("/plans/:id", async (req, res) => { await plans().deleteOne({ _id: req.params.id, user_id: req.user._id }); await all(req, res); });
}

/** Cel dodany z rozmowy. Ten sam tytuł drugi raz niczego nie zmienia. */
export async function addGoal(uid: string, g: { title: string; icon: GoalIcon; perWeek: number }): Promise<boolean> {
  const goals = collection<{ _id: string; user_id: string; title: string; icon: GoalIcon; perWeek: number; days: string[] }>("goals"), title = tidy(g.title.trim()).slice(0, 60);
  const own = await goals.find({ user_id: uid }, { projection: { title: 1 } }).toArray();
  if (own.some((x) => fold(x.title) === fold(title))) return false;
  if (own.length >= 12) throw new PlanError("Ta osoba ma już 12 celów, więc nowego nie dodano.");
  await goals.insertOne({ _id: newId(), user_id: uid, title, icon: g.icon, perWeek: g.perWeek, days: [] });
  return true;
}
