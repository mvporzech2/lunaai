import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake, requests } from "./fake-ai.ts";
import { addDays } from "../shared/cycle.ts";
import { moodEffects, nextDate, todayCards, weekStart, type Mood } from "../shared/life.ts";

process.env.NVIDIA_API_KEY = "test";
process.env.DEV_LOGIN = "1";
let mongo: MongoMemoryServer, server: Server, base: string;
let db: typeof import("../server/db.ts"), push: typeof import("../server/push.ts");
const today = new Date().toISOString().slice(0, 10);
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "life");
  push = await import("../server/push.ts");
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

async function login() {
  const r = await fetch(`${base}/auth/dev`, { method: "POST" });
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { cookie, "x-today": today, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, data: text.startsWith("data:") ? text : JSON.parse(text) };
  };
}
const profile = { name: "Ala", gender: "female", age: 25, height: 165, relationship: "single", consent: true, parentConsent: false, healthTab: true };

test("najbliższa data, także 29 lutego i przełom roku", () => {
  assert.equal(nextDate({ month: 1, day: 3 }, "2026-12-20"), "2027-01-03");
  assert.equal(nextDate({ month: 12, day: 20 }, "2026-12-20"), "2026-12-20");
  assert.equal(nextDate({ month: 2, day: 29 }, "2027-01-01"), "2027-02-28");
  assert.equal(nextDate({ month: 2, day: 29 }, "2028-01-01"), "2028-02-29");
  assert.equal(weekStart("2026-12-20"), "2026-12-14");
});
test("plan: życzenia dzień przed, pytanie dzień po, potem cisza", () => {
  const f = { id: "1", kind: "plan" as const, title: "Egzamin", question: "Jak poszło?", date: "2026-12-10" };
  const at = (d: string) => todayCards({ today: d, followUps: [f], dates: [], periodIn: null }).map((c) => c.kind);
  assert.deepEqual([at("2026-12-08"), at("2026-12-09"), at("2026-12-10"), at("2026-12-11"), at("2026-12-17"), at("2026-12-18")], [[], ["plan"], ["plan"], ["ask"], ["ask"], []]);
});
test("wpływ na nastrój dopiero od trzech dni z każdej strony", () => {
  const mood = (n: number, score: number, f: boolean): Mood => ({ date: addDays("2026-01-01", n), score, factors: f ? ["sleep"] : [], note: "" });
  assert.deepEqual(moodEffects([mood(0, 5, true), mood(1, 5, true), mood(2, 1, false), mood(3, 1, false), mood(4, 1, false)]), []);
  assert.equal(moodEffects([mood(0, 5, true), mood(1, 5, true), mood(5, 5, true), mood(2, 1, false), mood(3, 1, false), mood(4, 1, false)])[0].diff, 4);
});
test("powiadomienie domyślnie nie zdradza treści", () => {
  const cards = [{ kind: "period" as const, id: "period", text: "Okres za około 2 dni" }];
  assert.doesNotMatch(push.noteFor(cards, false, false)!.body, /okres/i);
  assert.match(push.noteFor(cards, false, true)!.body, /Okres/);
  assert.equal(push.noteFor([], false, true), null);
});
test("całość: plan z rozmowy, data, nastrój, tydzień, usunięcie konta", async () => {
  const call = await login();
  assert.equal((await call("GET", "/moods")).status, 403);
  await call("POST", "/onboarding", profile);
  for (const text of ["jutro mam egzamin", "urodziny Kuby są 24 grudnia", "hej"]) await call("POST", "/chat", { conversationId: null, text });
  const t = (await call("GET", "/today")).data;
  assert.ok(t.cards.some((c: any) => c.kind === "plan"));
  assert.equal((await call("GET", "/dates")).data[0].who, "Kuba");

  assert.equal((await call("PUT", `/moods/${today}`, { score: 4, factors: ["sleep", "sleep"], note: "" })).data[0].factors.length, 1);
  assert.equal((await call("PUT", `/moods/${addDays(today, 3)}`, { score: 4, factors: [], note: "" })).status, 400);
  assert.equal((await call("PUT", `/moods/${today}`, { score: 9, factors: [], note: "" })).status, 400);

  // Pytanie Luny otwiera rozmowę, a odpowiedź niesie je ze sobą do modelu.
  const id = t.cards.find((c: any) => c.kind === "plan").id;
  const { conversationId } = (await call("POST", `/follow-ups/${id}/open`)).data;
  assert.equal((await call("POST", `/follow-ups/${id}/open`)).status, 404);
  await call("POST", "/chat", { conversationId, text: "poszło super" });
  const sent = requests.findLast((r) => r.stream).messages;
  assert.deepEqual(sent.map((m: any) => m.role), ["system", "user", "assistant", "user"]);
  assert.match(sent[2].content, /egzamin/);

  const w = await call("POST", "/weekly");
  assert.equal(w.data.weeks[0].wins.length, 1);
  assert.equal(w.data.weeks[0].mood, 4);
  const uid = (await db.collection<any>("users").findOne({ google_sub: "dev:tester" }))!._id;
  assert.equal((await call("GET", "/export")).data.nastroj.length, 1);
  await call("DELETE", "/account");
  for (const name of db.OWNED) assert.equal(await db.collection(name).countDocuments({ user_id: uid }), 0, name);
});
test("PIN zamyka API, zgadywanie ma limit, a druga sesja też jest zamknięta", async () => {
  const call = await login();
  await call("POST", "/onboarding", profile);
  assert.equal((await call("PUT", "/lock/pin", { pin: "12" })).status, 400);
  await call("PUT", "/lock/pin", { pin: "4821" });
  assert.equal((await call("GET", "/me")).data.pin, true);
  await call("POST", "/lock");
  // Ekran blokady pokazuje tyle pól, ile cyfr ma PIN.
  assert.equal((await call("GET", "/lock")).data.size, 4);
  for (const path of ["/me", "/summary", "/export", "/moods"]) assert.equal((await call("GET", path)).status, 423, path);
  for (const [m, p] of [["DELETE", "/lock/pin"], ["PUT", "/lock/pin"], ["POST", "/lock/passkey/new"], ["DELETE", "/account"]]) assert.equal((await call(m, p, { pin: "0000" })).status, 423, p);
  assert.equal((await (await login())("GET", "/me")).status, 423);
  assert.equal((await call("POST", "/lock/open", { pin: "1111" })).status, 400);
  // PIN sprzed zapisywania długości: ekran jej nie zgaduje, a poznaje po pierwszym odblokowaniu.
  await db.collection<any>("users").updateMany({}, { $unset: { "pin.size": "" } });
  assert.equal((await call("GET", "/lock")).data.size, null);
  assert.equal((await call("POST", "/lock/open", { pin: "4821" })).status, 200);
  assert.equal((await call("GET", "/lock")).data.size, 4);
  assert.equal((await call("GET", "/me")).status, 200);
  await call("POST", "/lock");
  const tries = await Promise.all(Array.from({ length: 20 }, (_, i) => call("POST", "/lock/open", { pin: String(1000 + i) })));
  assert.equal(tries.filter((r) => r.status === 429).length >= 16, true);
  assert.equal((await call("POST", "/lock/open", { pin: "4821" })).status, 429);
  // Nie pamiętam PIN-u: link z maila (lokalnie wypisany w konsoli) ustawia nowy PIN, ale tylko raz.
  const logged: string[] = [], log = console.log;
  console.log = (...a: unknown[]) => { logged.push(a.join(" ")); };
  try {
    assert.equal((await call("POST", "/lock/forgot")).status, 200);
    assert.equal((await call("POST", "/lock/forgot")).status, 429);
  } finally { console.log = log; }
  const token = /#nowy-pin=([\w-]+)/.exec(logged.join("\n"))![1];
  const anon = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.status);
  assert.equal(await anon("/pin-reset/check", { token }), 200);
  assert.equal(await anon("/pin-reset/check", { token: token.slice(0, -2) + "xx" }), 410);
  assert.equal(await anon("/pin-reset", { token, pin: "12" }), 400);
  assert.equal(await anon("/pin-reset", { token, pin: "5555" }), 200);
  assert.equal(await anon("/pin-reset", { token, pin: "6666" }), 410);
  assert.equal((await call("GET", "/me")).status, 423);
  assert.equal((await call("POST", "/lock/open", { pin: "5555" })).status, 200);
  assert.equal((await call("GET", "/me")).data.pin, true);
  assert.equal((await call("DELETE", "/lock/pin", { current: "5555" })).status, 200);
});
test("powiadomienia: obcy adres odrzucony, najwyżej raz dziennie", async () => {
  const call = await login();
  for (const endpoint of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://evil.com/fcm.googleapis.com", "https://xfcm.googleapis.com/x"]) {
    assert.equal((await call("PUT", "/push", { endpoint, keys: { p256dh: "a", auth: "b" } })).status, 400, endpoint);
  }
  assert.match((await call("GET", "/push/key")).data.key, /^[\w-]{80,}$/);
  const users = db.collection<any>("users"), me = (await users.findOne({ google_sub: "dev:tester" }))!;
  await db.collection<any>("push").insertOne({ _id: "x", user_id: me._id, endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "a", auth: "b" } });
  await push.sendReminders({ today: "2026-12-16", hour: 9 });
  assert.equal((await users.findOne({ _id: me._id }))!.reminded_on, undefined);
  await push.sendReminders({ today: "2026-12-16", hour: 17 });
  assert.equal((await users.findOne({ _id: me._id }))!.reminded_on, "2026-12-16");
});

test("indeksy zakładają się raz, a kolejny start tylko sprawdza znacznik", async () => {
  const names = async () => (await db.collection("facts").indexes()).map((i) => i.name);
  assert.ok((await names()).includes("user_id_1_person_id_1_key_1"));
  const setup = db.collection<{ _id: string; mark: string }>("setup"), mark = (await setup.findOne({ _id: "indexes" }))?.mark;
  assert.ok(mark);
  // Nieaktualny znacznik oznacza zmianę listy: brakujący indeks musi wrócić.
  await db.collection("facts").dropIndex("user_id_1_person_id_1_key_1");
  await setup.updateOne({ _id: "indexes" }, { $set: { mark: "stary" } });
  await db.close(); await db.connect(mongo.getUri(), "life");
  assert.ok((await names()).includes("user_id_1_person_id_1_key_1"));
  assert.equal((await db.collection<{ _id: string; mark: string }>("setup").findOne({ _id: "indexes" }))?.mark, mark);
});
