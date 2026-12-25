// Panel administratora: kto się dostanie, co zobaczy i co może zmienić.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake } from "./fake-ai.ts";

process.env.NVIDIA_API_KEY = "test"; process.env.ADMIN_EMAIL = "Szef@Example.com";
let mongo: MongoMemoryServer, server: Server, base: string, db: typeof import("../server/db.ts");
const JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "admin");
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; data: any; type: string }>;
async function person(email: string, age = 25) {
  const u = await db.upsertUser(`test:${email}`, email, null, "");
  const device = async (): Promise<Call> => {
    const token = randomBytes(32).toString("base64url");
    await db.createSession(createHash("sha256").update(token).digest("hex"), u._id, Date.now() + 864e5);
    return async (method, path, body) => {
      const res = await fetch(base + path, { method, headers: { cookie: `luna_session=${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), text = await res.text();
      return { status: res.status, data: /^[[{]/.test(text) ? JSON.parse(text) : text, type: res.headers.get("content-type") ?? "" };
    };
  };
  const call = await device(), on = await call("POST", "/onboarding", { name: email.split("@")[0], gender: "other", age, height: 170, relationship: "single", consent: true, parentConsent: age < 16, healthTab: false });
  assert.equal(on.status, 200, JSON.stringify(on.data));
  return { id: u._id, call, device };
}
let boss: Awaited<ReturnType<typeof person>>, ala: Awaited<ReturnType<typeof person>>, conv = "", photo = "";
const ROUTES = () => [["POST", "/admin/open"], ["POST", "/admin/search"], ["GET", "/admin/log"], ["GET", `/admin/users/${ala.id}`], ["PATCH", `/admin/users/${ala.id}`], ["PUT", `/admin/users/${ala.id}/block`], ["DELETE", `/admin/users/${ala.id}/block`], ["DELETE", `/admin/users/${ala.id}`],
  ["GET", `/admin/users/${ala.id}/talks`], ["GET", `/admin/users/${ala.id}/talks/${conv}`], ["GET", `/admin/users/${ala.id}/photos`], ["GET", `/admin/users/${ala.id}/photos/${photo}`], ["GET", `/admin/users/${ala.id}/bottles`]] as const;
const body = (m: string) => (m === "GET" ? undefined : { pin: "1234", days: 1, reason: "", name: "Zmiana" });

test("panel nie istnieje dla nikogo poza administratorem", async () => {
  boss = await person("szef@example.com"); ala = await person("ala@example.com", 15);
  const sent = await ala.call("POST", "/chat", { conversationId: null, text: "Zobacz moje zdjęcie", photo: JPG });
  assert.equal(sent.status, 200);
  conv = (await ala.call("GET", "/conversations")).data[0].id;
  photo = (await ala.call("GET", `/conversations/${conv}`)).data[0].meta.photo;
  await ala.call("PUT", "/lock/pin", { pin: "1234" });
  // Podobne adresy nie wystarczą, a odpowiedź jest taka sama jak dla adresu, którego nie ma.
  const thieves = [ala, await person("szef@example.com.pl"), await person("szef+1@example.com"), await person("xszef@example.com")];
  const nothing = (await ala.call("GET", "/nie-ma-takiej-trasy")).data;
  for (const t of thieves) for (const [m, p] of ROUTES()) { const r = await t.call(m, p, body(m)); assert.equal(r.status, 404, `${m} ${p}`); assert.deepEqual(r.data, nothing); }
  assert.equal((await ala.call("GET", "/me")).data.admin, undefined);
  assert.equal((await boss.call("GET", "/me")).data.admin, true);
  for (const [m, p] of ROUTES()) assert.equal((await fetch(base + p, { method: m })).status, 401);
  assert.equal(await db.collection("admin_log").countDocuments(), 0);
});
test("adresu nie da się podmienić, żeby zostać administratorem", async () => {
  await ala.call("PATCH", "/me", { email: "szef@example.com", admin: true, name: "Ala" });
  const me = (await ala.call("GET", "/me")).data;
  assert.deepEqual([me.email, me.admin], ["ala@example.com", undefined]);
});
test("administrator wchodzi dopiero po PIN-ie, osobno na każdym urządzeniu", async () => {
  for (const [m, p] of ROUTES()) assert.equal((await boss.call(m, p, body(m))).status, 428, `bez PIN-u: ${m} ${p}`);
  await boss.call("PUT", "/lock/pin", { pin: "482913" });
  for (const [m, p] of ROUTES().slice(1)) assert.equal((await boss.call(m, p, body(m))).status, 428, `przed wejściem: ${m} ${p}`);
  assert.equal((await boss.call("POST", "/admin/open", { pin: "0000" })).status, 400);
  assert.equal((await boss.call("POST", "/admin/open", { pin: "482913" })).status, 200);
  assert.equal((await boss.call("POST", "/admin/search", {})).status, 200);
  const other = await boss.device();
  assert.equal((await other("POST", "/admin/search", {})).status, 423);
  await other("POST", "/lock/open", { pin: "482913" });
  assert.equal((await other("POST", "/admin/search", {})).status, 428);
  // Zablokowanie aplikacji i upływ czasu zamykają też panel.
  await boss.call("POST", "/lock"); await boss.call("POST", "/lock/open", { pin: "482913" });
  assert.equal((await boss.call("GET", "/admin/log")).status, 428);
  await boss.call("POST", "/admin/open", { pin: "482913" });
  await db.collection<any>("sessions").updateMany({ user_id: boss.id }, { $set: { admin_until: new Date(Date.now() - 1000) } });
  assert.equal((await boss.call("GET", "/admin/log")).status, 428);
  await boss.call("POST", "/admin/open", { pin: "482913" });
});
test("lista, rozmowy i zdjęcia, bez skrótów PIN-u i kluczy", async () => {
  const all = (await boss.call("POST", "/admin/search", {})).data;
  assert.equal(all.total, 5);
  assert.doesNotMatch(JSON.stringify(all), /hash|salt|google_sub|test:/);
  const found = (await boss.call("POST", "/admin/search", { q: "ALA@" })).data;
  assert.deepEqual([found.total, found.users[0].minor, found.users[0].said], [1, true, 1]);
  assert.equal((await boss.call("POST", "/admin/search", { q: ".*" })).data.total, 0);
  const at = `/admin/users/${ala.id}`;
  assert.equal((await boss.call("GET", `${at}/talks`)).data[0].count, 2);
  const talk = (await boss.call("GET", `${at}/talks/${conv}`)).data;
  assert.deepEqual([talk[0].text, talk[0].mine, talk[0].hasPhoto], ["Zobacz moje zdjęcie", true, true]);
  assert.equal((await boss.call("GET", `${at}/photos`)).data.length, 1);
  assert.match((await boss.call("GET", `${at}/photos/${photo}`)).type, /image\/jpeg/);
  // Numer cudzej rozmowy pod inną osobą nic nie zwraca.
  assert.equal((await boss.call("GET", `/admin/users/${boss.id}/talks/${conv}`)).status, 404);
});
test("zmiana danych: wiek włącza i wyłącza ochronę, a adresu zmienić się nie da", async () => {
  const at = `/admin/users/${ala.id}`;
  assert.equal((await boss.call("PATCH", at, { age: 9 })).status, 400);
  const r = (await boss.call("PATCH", at, { name: "Alicja", age: 19, email: "szef@example.com" })).data;
  assert.deepEqual([r.name, r.age, r.minor, r.email], ["Alicja", 19, false, "ala@example.com"]);
  assert.equal((await boss.call("PATCH", at, { age: 15 })).data.minor, true);
});
test("blokada działa od razu na wszystkich trasach, mija po czasie i nie dotyczy administratora", async () => {
  const at = `/admin/users/${ala.id}/block`;
  assert.equal((await boss.call("PUT", at, { days: 0, reason: "" })).status, 400);
  assert.equal((await boss.call("PUT", at, { days: 7, reason: "Spam" })).status, 200);
  for (const [m, p] of [["GET", "/me"], ["GET", "/lock"], ["POST", "/chat"], ["GET", "/export"], ["DELETE", "/account"], ["POST", "/onboarding"]]) {
    const r = await ala.call(m, p, m === "GET" ? undefined : {});
    assert.equal(r.status, 403, p); assert.equal(r.data.blocked.reason, "Spam");
  }
  await db.collection<any>("users").updateOne({ _id: ala.id }, { $set: { "blocked.until": new Date(Date.now() - 1000) } });
  assert.equal((await ala.call("GET", "/me")).status, 200);
  assert.equal((await boss.call("PUT", at, { days: null, reason: "" })).data.block.until, null);
  assert.equal((await ala.call("GET", "/me")).status, 403);
  await boss.call("DELETE", at);
  assert.equal((await ala.call("GET", "/me")).status, 200);
  assert.equal((await boss.call("PUT", `/admin/users/${boss.id}/block`, { days: null, reason: "" })).status, 403);
  assert.equal((await boss.call("DELETE", `/admin/users/${boss.id}`)).status, 403);
});
test("usunięcie konta kasuje dane, a dziennik pamięta każde działanie", async () => {
  assert.equal((await boss.call("DELETE", `/admin/users/${ala.id}`)).status, 200);
  assert.equal((await ala.call("GET", "/me")).status, 401);
  for (const name of db.OWNED) assert.equal(await db.collection(name).countDocuments({ user_id: ala.id }), 0, name);
  const log = (await boss.call("GET", "/admin/log")).data, done = new Set(log.map((l: any) => l.action));
  for (const a of ["open", "talk", "photos", "edit", "block", "unblock", "remove"]) assert.ok(done.has(a), a);
  assert.doesNotMatch(JSON.stringify(log), /ala@example/);
});
