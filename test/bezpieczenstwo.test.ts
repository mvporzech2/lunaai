// Każdy test próbuje jednej luki tak, jak zrobiłby to ktoś obcy.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake } from "./fake-ai.ts";
import { NICKS } from "../shared/team.ts";

process.env.NVIDIA_API_KEY = process.env.GROQ_API_KEY = "test";
process.env.DEV_LOGIN = "1"; process.env.LEARN_MIN_MS = "0";
let mongo: MongoMemoryServer, server: Server, base: string, db: typeof import("../server/db.ts"), extras: typeof import("../server/extras.ts");
const today = new Date().toISOString().slice(0, 10);
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = process.env.GROQ_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "bezpieczenstwo");
  server = (await import("../server/app.ts")).app.listen(0);
  extras = await import("../server/extras.ts");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
type Call = (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; data: any }>;
const client = (cookie: string): Call => async (method, path, body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { cookie, "x-today": today, "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), text = await res.text();
  return { status: res.status, data: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
};
const profile = (name: string, age = 25) => ({ name, gender: "female", age, height: 165, relationship: "single", consent: true, parentConsent: age < 16, healthTab: true });
/** Osoba i dowolna liczba jej urządzeń. */
async function person(name: string, age = 25, onboard = true) {
  const u = await db.upsertUser(`test:${name}`, `${name}@example.com`, null, name);
  const device = async () => { const token = randomBytes(32).toString("base64url"); await db.createSession(hash(token), u._id, Date.now() + 864e5); return client(`luna_session=${token}`); };
  const call = await device();
  if (onboard) assert.equal((await call("POST", "/onboarding", profile(name, age))).status, 200);
  return { id: u._id, call, device };
}

test("odblokowany telefon nie wystarcza, żeby zmienić PIN, wyłączyć blokadę ani usunąć konta", async () => {
  const { call, device } = await person("pin");
  assert.equal((await call("PUT", "/lock/pin", { pin: "4821" })).status, 200);
  const other = await device();
  assert.equal((await other("POST", "/lock/open", { pin: "4821" })).status, 200);
  for (const [m, p] of [["PUT", "/lock/pin"], ["DELETE", "/lock/pin"], ["DELETE", "/account"]] as const) assert.equal((await call(m, p, { pin: "9999" })).status, 400, `${m} ${p}`);
  assert.equal((await call("DELETE", "/lock/pin", { current: "0000" })).status, 400);
  // Zmiana z dobrym PIN-em działa, a drugie urządzenie od razu się zamyka.
  assert.equal((await call("PUT", "/lock/pin", { pin: "777777", current: "4821" })).status, 200);
  assert.equal((await call("GET", "/me")).status, 200);
  assert.equal((await other("GET", "/me")).status, 423);
  // Zgadywanie w ustawieniach ma ten sam limit co na ekranie blokady.
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => call("DELETE", "/lock/pin", { current: String(1000 + i) })));
  assert.ok(tries.some((r) => r.status === 429) && tries.every((r) => r.status !== 200));
  assert.equal((await call("DELETE", "/account", { current: "777777" })).status, 429);
});
test("link do nowego PIN-u: zmyślony nie obciąża serwera, a dobry zamyka wszystkie urządzenia", async () => {
  const { call, device } = await person("link"), anon = client("");
  await call("PUT", "/lock/pin", { pin: "4821" });
  const other = await device(), start = performance.now();
  for (const r of await Promise.all(Array.from({ length: 60 }, () => anon("POST", "/pin-reset", { token: randomBytes(32).toString("base64url"), pin: "1234" })))) assert.equal(r.status, 410);
  assert.ok(performance.now() - start < 1500, "skrót PIN-u liczy się dopiero dla prawdziwego linku");
  const logged: string[] = [], log = console.log;
  console.log = (...a: unknown[]) => { logged.push(a.join(" ")); };
  let sent: { status: number }[];
  try { sent = await Promise.all(Array.from({ length: 5 }, () => other("POST", "/lock/forgot"))); } finally { console.log = log; }
  assert.equal(sent.filter((r) => r.status === 200).length, 1, "kilka kliknięć naraz to jeden mail");
  const token = /#nowy-pin=([\w-]+)/.exec(logged.join("\n"))![1];
  assert.equal((await call("GET", "/me")).status, 200);
  assert.equal((await anon("POST", "/pin-reset", { token, pin: "5555" })).status, 200);
  assert.equal((await call("GET", "/me")).status, 423);
});
test("wylogowanie innych urządzeń zostawia tylko to jedno", async () => {
  const { call, device } = await person("urzadzenia"), a = await device(), b = await device(), stranger = await person("ktos");
  assert.deepEqual((await call("DELETE", "/sessions/others", {})).data, { closed: 2 });
  assert.deepEqual([(await call("GET", "/me")).status, (await a("GET", "/me")).status, (await b("GET", "/me")).status, (await stranger.call("GET", "/me")).status], [200, 401, 401, 200]);
});
test("zapytania z obcej strony, zepsute ciasteczko i duże dane bez logowania odpadają", async () => {
  const { call } = await person("obce"), anon = client("");
  assert.equal((await call("DELETE", "/account", {}, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await call("DELETE", "/account", {}, { origin: "https://zla.example" })).status, 403);
  assert.equal((await call("GET", "/me")).status, 200);
  const back = await fetch(`${base}/auth/google/callback?code=x&state=y`, { redirect: "manual", headers: { cookie: "luna_oauth=%E0%A4%A; luna_session=%" } });
  assert.ok(back.status < 500, String(back.status));
  const big = JSON.stringify({ text: "a".repeat(300_000) });
  for (const p of ["/chat", "/learn/read", "/health/import"]) assert.equal((await anon("POST", p, big)).status, 401, p);
  assert.equal((await anon("POST", "/bottle/peek", big)).status, 413);
  assert.equal((await call("POST", "/moods", big)).status, 413);
});
test("wyszukiwarki nie da się zawiesić spacjami", async () => {
  const { id, call } = await person("spacje");
  await db.collection<any>("messages").insertOne({ _id: "spacje", user_id: id, conversation_id: "x", role: "user", content: " ".repeat(3900) + "a", meta: {}, created_at: new Date() });
  assert.ok(extras.loose(`a${" ".repeat(50)}b`).length < 40);
  const start = performance.now();
  assert.equal((await call("POST", "/search", { q: `a${" ".repeat(40)}b` })).status, 200);
  assert.ok(performance.now() - start < 1500);
});
test("wieku nie da się podmienić drugim zapytaniem", async () => {
  const { id, call } = await person("wiek", 14, false);
  const all = await Promise.all([14, 30, 31, 32].map((age) => call("POST", "/onboarding", profile("Ola", age))));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  const age = (await call("GET", "/me")).data.age, saved = await db.collection<any>("users").findOne({ _id: id });
  assert.equal(all.find((r) => r.status === 200)!.data.age, age);
  assert.equal(saved.age, age);
});
test("limity trzymają się także przy zapytaniach naraz", async () => {
  const { id, call } = await person("limity");
  await Promise.all(Array.from({ length: 6 }, (_, i) => call("POST", "/learn", { topic: `Temat numer ${i}`, level: "start" })));
  assert.ok(await db.collection("courses").countDocuments({ user_id: id }) <= 2);
  const counted = await Promise.all(Array.from({ length: 30 }, () => db.countMessage(`${id}:proba`, 7, id)));
  assert.equal(counted.filter(Boolean).length, 7);
});
test("import z powtórkami w pliku i zmyślone daty", async () => {
  const { call } = await person("import");
  const log = { date: "2026-01-05", tags: { mood: ["calm", "constructor", "__proto__"] }, note: "", temperature: null, weight: null };
  const r = await call("POST", "/health/import", { periods: [{ start: "2026-01-05", end: null }, { start: "2026-01-05", end: null }, { start: "2026-01-07", end: null }], logs: [log, log] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const health = (await call("GET", "/health")).data;
  assert.equal(health.periods.length, 1);
  assert.deepEqual(health.logs.map((l: any) => l.tags), [{ mood: ["calm"] }]);
  assert.equal((await call("PUT", "/moods/0001-01-01", { score: 3, factors: [], note: "" })).status, 400);
  assert.equal((await call("PUT", "/conversations/nie-ma/mode", { mode: null })).status, 404);
});
test("równoległe dołączenie do drużyny nie mnoży kursów, a usunięcie konta sprząta zaproszenie", async () => {
  const boss = await person("szefowa"), guest = await person("gosc");
  const { data } = await boss.call("POST", "/learn", { topic: "Fotosynteza", level: "start" });
  for (let i = 0; i < 100 && (await boss.call("GET", "/learn")).data.courses?.find((c: any) => c.id === data.id)?.status !== "ready"; i++) await new Promise((r) => setTimeout(r, 100));
  const made = await boss.call("POST", "/teams", { course: data.id, nick: NICKS[0] });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  const code = made.data[0].code;
  await Promise.all(Array.from({ length: 5 }, () => guest.call("POST", `/teams/${code}/join`, { nick: NICKS[1] })));
  assert.equal(await db.collection("courses").countDocuments({ user_id: guest.id }), 1);
  assert.equal(await db.collection("team_members").countDocuments({ user_id: guest.id }), 1);
  await boss.call("DELETE", "/account");
  assert.equal(await db.collection<any>("teams").countDocuments({ _id: code }), 1, "druga osoba uczy się dalej");
  await guest.call("DELETE", "/account");
  assert.equal(await db.collection<any>("teams").countDocuments({ _id: code }), 0);
});
test("usunięcie konta w trakcie odpowiedzi nic po sobie nie zostawia", async () => {
  const { id, call } = await person("znikam"), chat = call("POST", "/chat", { conversationId: null, text: "Cześć, co u Ciebie?" });
  for (let i = 0; i < 100 && !await db.collection("messages").countDocuments({ user_id: id }); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal((await call("DELETE", "/account")).status, 200);
  await chat;
  await new Promise((r) => setTimeout(r, 300));
  for (const name of db.OWNED) assert.equal(await db.collection(name).countDocuments({ user_id: id }), 0, name);
});
test("zadania w tle z ustawionym sekretem uruchamia tylko Vercel", async () => {
  const anon = client("");
  process.env.CRON_SECRET = "tajne";
  try {
    for (const p of ["/cron", "/learn-tick"]) {
      assert.equal((await anon("GET", p)).status, 401, p);
      assert.equal((await anon("GET", p, undefined, { authorization: "Bearer tajne" })).status, 200, p);
    }
  } finally { delete process.env.CRON_SECRET; }
});
test("polityka treści zna skrypt motywu z index.html i nie wpuszcza obcych", () => {
  const inline = /<script>([\s\S]*?)<\/script>/.exec(readFileSync("index.html", "utf8"))![1];
  const all = JSON.parse(readFileSync("vercel.json", "utf8")).headers.find((h: any) => h.source === "/(.*)").headers, csp = all.find((h: any) => h.key === "Content-Security-Policy").value as string;
  assert.ok(csp.includes(`'sha256-${createHash("sha256").update(inline).digest("base64")}'`), "po zmianie skryptu w index.html popraw skrót w vercel.json");
  const scripts = /script-src ([^;]+)/.exec(csp)![1];
  assert.doesNotMatch(scripts, /unsafe|https?:|\*/);
  assert.match(csp, /connect-src 'self' data: blob:;/);
});
