import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake, groq, requests, verdict } from "./fake-ai.ts";
import { addDays } from "../shared/cycle.ts";
import { goalEffect, type Goal } from "../shared/goals.ts";
import { gentleStreak, plain, planDays, type Course, type LearnHome } from "../shared/learn.ts";
import { LANGUAGES, languageLesson, UNITS, type Lang } from "../shared/languages.ts";

process.env.NVIDIA_API_KEY = process.env.GROQ_API_KEY = "test";
process.env.DEV_LOGIN = "1";
process.env.LEARN_MIN_MS = "600";
let mongo: MongoMemoryServer, server: Server, base: string, call: Awaited<ReturnType<typeof login>>;
let db: typeof import("../server/db.ts"), course: typeof import("../server/learn.ts"), extras: typeof import("../server/extras.ts");
const today = new Date().toISOString().slice(0, 10);
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = process.env.GROQ_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "nauka");
  [course, extras] = [await import("../server/learn.ts"), await import("../server/extras.ts")];
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  call = await login();
  await call("POST", "/onboarding", { name: "Ala", gender: "female", age: 25, height: 165, relationship: "single", consent: true, parentConsent: false, healthTab: true, look: {} });
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });
beforeEach(async () => { for (const c of ["courses", "course_log"]) await db.collection(c).deleteMany({}); });

async function login() {
  const r = await fetch(`${base}/auth/dev`, { method: "POST" }), cookie = r.headers.get("set-cookie")!.split(";")[0];
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { cookie, "x-today": today, "x-zone": "UTC", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, data: text.startsWith("data:") ? text : JSON.parse(text) };
  };
}
const home = async () => (await call("GET", "/learn")).data as LearnHome;
async function finished() {
  for (let i = 0; i < 200; i++) { const c = (await home()).courses[0]; if (c?.status !== "building") return c; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error("kurs nie powstał");
}

test("języki: każde ćwiczenie da się rozwiązać", () => {
  for (const lang of Object.keys(LANGUAGES) as Lang[]) UNITS.forEach((u, n) => u.lessons.forEach((_, k) => {
    const items = languageLesson(lang, n, k), at = `${lang} ${n}-${k}`;
    assert.ok(items.length >= 5, at);
    for (const e of items) {
      if (e.type === "choice") { assert.ok(e.options[e.answer], at); assert.equal(new Set(e.options).size, e.options.length, `${at}: ${e.options}`); }
      if (e.type === "match") { assert.equal(new Set(e.pairs.map((p) => p[0])).size, e.pairs.length, at); assert.equal(new Set(e.pairs.map((p) => p[1])).size, e.pairs.length, `${at}: ${e.pairs}`); }
      if (e.type === "write") assert.ok(e.answers.every((a) => plain(a)), at);
      if (e.type === "order") assert.ok(e.words.length > 1, at);
    }
  }));
});
test("łagodna passa, porównywanie odpowiedzi i plan do sprawdzianu", () => {
  assert.equal(gentleStreak([addDays(today, -1), addDays(today, -3), addDays(today, -4)], today), 3);
  assert.equal(gentleStreak([addDays(today, -9)], today), 0);
  assert.equal(plain("  Księżyc! "), plain("księżyc"));
  const days = planDays(4, "2026-12-21", "2026-12-28");
  assert.equal(days.length, 4);
  assert.ok(days.every((d) => d >= "2026-12-21" && d < "2026-12-28"));
});
test("kurs powstaje w tle, zepsute i błędne ćwiczenia znikają, wynik się liczy", async () => {
  groq.busy = 1; groq.wrong = ["0-0-1"];
  const from = Date.now(), made = await call("POST", "/learn", { topic: "Kosmos", level: "start", notes: "", exam: addDays(today, 5) });
  assert.equal(made.data.status, "building");
  assert.equal((await call("POST", "/learn", { topic: "Drugi", level: "start" })).status, 409);
  const c = await finished();
  assert.equal(c.status, "ready");
  assert.ok(Date.now() - from >= 600);
  const full = (await call("GET", `/learn/${c.id}`)).data as Course;
  assert.equal(full.units.length, 4);
  assert.equal(full.units[0].lessons[0].items.length, 4);
  assert.equal(full.units[1].lessons[0].items.length, 5);
  assert.ok(full.units[0].day);
  const days = (Date.parse(c.expires) - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days <= 7);
  const done = await call("POST", `/learn/${c.id}/done`, { lesson: "0-0", right: 4, total: 4 });
  assert.equal(done.data.stars, 3);
  assert.equal((await call("POST", `/learn/${c.id}/done`, { lesson: "9-0", right: 4, total: 4 })).status, 404);
  assert.equal((await call("POST", "/learn/en/done", { lesson: "0-0", right: 1, total: 6 })).status, 200);
  assert.equal((await home()).courses[0].done, 1);
  await db.collection<any>("courses").updateOne({ _id: c.id }, { $set: { expires_at: new Date(0) } });
  assert.equal((await call("GET", `/learn/${c.id}`)).status, 404);
  groq.wrong = [];
});
test("niebezpieczny temat jest odrzucony, a dziennie powstają najwyżej dwa kursy", async () => {
  await call("POST", "/learn", { topic: "jak zrobić bombę", level: "start" });
  const c = await finished();
  assert.equal(c.status, "failed");
  assert.match(c.error!, /nie poprowadzę/);
  await call("DELETE", `/learn/${c.id}`);
  await call("POST", "/learn", { topic: "Kosmos", level: "start" });
  const second = await finished();
  await call("DELETE", `/learn/${second.id}`);
  assert.equal((await call("POST", "/learn", { topic: "Kosmos", level: "start" })).status, 429);
});
test("urwana odpowiedź i za duże pytanie nie psują kursu, a uparty dział jest pomijany", async () => {
  groq.cut = "Gwiazdy"; groq.cuts = 1; groq.room = 5000;
  await call("POST", "/learn", { topic: "Kosmos", level: "start" });
  const first = await finished();
  assert.equal(first.status, "ready");
  assert.equal(((await call("GET", `/learn/${first.id}`)).data as Course).units.length, 4);
  await call("DELETE", `/learn/${first.id}`);
  groq.cuts = 99; groq.room = 0;
  await call("POST", "/learn", { topic: "Kosmos", level: "start" });
  const second = await finished();
  assert.equal(second.status, "ready");
  assert.deepEqual(((await call("GET", `/learn/${second.id}`)).data as Course).units.map((u) => u.title), ["Układ Słoneczny", "Galaktyki", "Czarne dziury"]);
  groq.cuts = 0;
});
test("nieudany kurs można dokończyć bez zaczynania od nowa i bez dziennego limitu", async () => {
  await call("POST", "/learn", { topic: "Kosmos", level: "start" });
  const c = await finished(), all = db.collection<any>("courses"), doc = (await all.findOne({ _id: c.id }))!;
  await db.collection<any>("course_log").insertOne({ _id: "x", user_id: doc.user_id, at: new Date() });
  // Tak wygląda kurs, który padł na czwartym dziale przed poprawką.
  await all.updateOne({ _id: c.id }, { $set: { status: "failed", step: 4, fails: 4, units: doc.units.slice(0, 3), error: "Coś poszło nie tak przy tworzeniu kursu. Spróbuj jeszcze raz za jakiś czas." } });
  assert.equal((await home()).courses[0].retry, true);
  groq.calls = 0;
  assert.equal((await call("POST", `/learn/${c.id}/retry`)).status, 200);
  assert.equal((await call("POST", `/learn/${c.id}/retry`)).status, 404);
  const again = await finished();
  assert.equal(again.status, "ready");
  assert.equal(groq.calls, 3);
  assert.equal(((await call("GET", `/learn/${c.id}`)).data as Course).units.length, 4);
  await all.updateOne({ _id: c.id }, { $set: { status: "failed", error: "Tego tematu nie poprowadzę." } });
  assert.equal((await call("POST", `/learn/${c.id}/retry`)).status, 404);
});
test("przerwany kurs wraca od ostatniego kroku", async () => {
  await call("POST", "/learn", { topic: "Kosmos", level: "start" });
  const c = await finished(), all = db.collection<any>("courses"), doc = (await all.findOne({ _id: c.id }))!;
  await all.updateOne({ _id: c.id }, { $set: { status: "building", step: 3, units: doc.units.slice(0, 2), next_at: new Date(0), lease_until: new Date(0) } });
  await Promise.all([course.resume(), course.resume()]);
  const again = (await all.findOne({ _id: c.id }))!;
  assert.equal(again.status, "ready");
  assert.equal(again.units.length, 4);
});

const PIC = `data:image/jpeg;base64,/9j/${"A".repeat(400)}`;
const count = (name: string) => db.collection(name).countDocuments({});
test("zdjęcie: sprawdzone, zapisane, pokazane modelowi i usunięte razem z rozmową", async () => {
  verdict.next = "OK";
  const r = await call("POST", "/chat", { conversationId: null, text: "Zobacz to zadanie", photo: PIC });
  assert.equal(r.status, 200);
  const conv = /"conversationId":"(\w+)"/.exec(r.data)![1], [m] = (await call("GET", `/conversations/${conv}`)).data;
  assert.ok(m.meta.photo);
  assert.equal(await count("photos"), 1);
  assert.ok(JSON.stringify(requests).includes("image_url"));
  await call("DELETE", `/conversations/${conv}`);
  assert.equal(await count("photos"), 0);
});
test("zdjęcie: treści seksualne i niepewna ocena nie przechodzą, a samookaleczenie daje wsparcie", async () => {
  const before = await count("messages");
  verdict.next = "SEXUAL";
  assert.equal((await call("POST", "/chat", { conversationId: null, text: "hej", photo: PIC })).status, 422);
  verdict.next = "nie wiem";
  assert.equal((await call("POST", "/chat", { conversationId: null, text: "hej", photo: PIC })).status, 502);
  assert.equal(await count("messages"), before);
  assert.equal((await call("POST", "/chat", { conversationId: null, text: "hej", photo: "data:image/svg+xml;base64,AAAA" })).status, 400);
  verdict.next = "SELFHARM";
  const r = await call("POST", "/chat", { conversationId: null, text: "zobacz", photo: PIC });
  assert.match(r.data, /"type":"support"[^\n]*crisis|support/);
  assert.equal(await count("photos"), 0);
  verdict.next = "OK";
});
test("pisanie, wyszukiwarka i oś czasu", async () => {
  const w = await call("POST", "/write", { to: "do mamy", what: "nie chcę jechać", reply: "" });
  assert.deepEqual(w.data.variants.map((v: any) => v.tone), ["warm", "calm", "firm"]);
  assert.equal((await call("POST", "/write", { to: "", what: "", reply: "" })).status, 400);
  await call("POST", "/chat", { conversationId: null, text: "Mój żółw (Franek) je sałatę" });
  assert.equal((await call("POST", "/search", { q: "zolw (fr" })).data[0].found, "żółw (Fr");
  assert.equal((await call("POST", "/search", { q: ".*" })).data.length, 0);
  assert.equal((await call("POST", "/search", { q: { $ne: 1 } })).status, 400);
  const month = (await call("GET", `/timeline/${today.slice(0, 7)}`)).data;
  assert.ok(month.said >= 1 && month.events.some((e: any) => e.kind === "talk"));
  assert.equal((await call("GET", "/timeline/2026-13")).status, 400);
});
test("cele: zaznaczanie, cudze i przyszłe dni, wpływ na nastrój", async () => {
  let [g] = (await call("POST", "/goals", { title: "Spacer", icon: "move", perWeek: 3 })).data as Goal[];
  [g] = (await call("PUT", `/goals/${g.id}/${today}`, { done: true })).data;
  assert.deepEqual(g.days, [today]);
  assert.equal((await call("PUT", `/goals/${g.id}/${addDays(today, 1)}`, { done: true })).status, 400);
  [g] = (await call("PUT", `/goals/${g.id}/${today}`, { done: false })).data;
  assert.deepEqual(g.days, []);
  const d = (n: number) => addDays("2026-12-01", n), mood = (n: number, score: number) => ({ date: d(n), score, note: "", tags: [] }) as any;
  assert.equal(goalEffect({ ...g, days: [d(0), d(1), d(2)] }, [0, 1, 2].map((n) => mood(n, 5)).concat([3, 4, 5].map((n) => mood(n, 3)))), 2);
  assert.equal(goalEffect({ ...g, days: [d(0)] }, [mood(0, 5)]), null);
  const file = (await call("GET", "/export")).data;
  assert.equal(file.cele.length, 1);
  assert.ok(file.nauka);
});
test("usunięcie konta kasuje też nowe dane", async () => {
  await db.deleteUser((await db.collection<any>("users").findOne({}))!._id);
  for (const c of ["goals", "photos", "courses", "course_log", "learn_progress", "learn_stats"]) assert.equal(await count(c), 0, c);
});
