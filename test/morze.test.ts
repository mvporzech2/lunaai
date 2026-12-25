// List w butelce i Impreza.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake, requests } from "./fake-ai.ts";
import { bottleId, BOTTLES_DAILY, bottleTrouble } from "../shared/bottle.ts";
import { deal, DECK_IDS, DECKS, podium } from "../shared/party.ts";

process.env.NVIDIA_API_KEY = process.env.GROQ_API_KEY = "test";
process.env.DEV_LOGIN = "1";
let mongo: MongoMemoryServer, server: Server, base: string, db: typeof import("../server/db.ts");
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = process.env.GROQ_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "morze");
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; data: any }>;
const caller = (cookie = ""): Call => async (method, path, body) => { const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(cookie && { cookie }) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: res.status, data: await res.json() }; };
const stranger = caller();
async function person(name: string, age = 25): Promise<{ call: Call; id: string }> {
  const r = await fetch(`${base}/auth/dev`, { method: "POST" }), cookieName = r.headers.get("set-cookie")!.split("=")[0];
  const u = await db.upsertUser(`test:${name}`, `${name}@example.com`, null, name), token = randomBytes(32).toString("base64url");
  await db.createSession(createHash("sha256").update(token).digest("hex"), u._id, Date.now() + 864e5);
  const call = caller(`${cookieName}=${token}`), on = await call("POST", "/onboarding", { name, gender: "female", age, height: 170, relationship: "single", consent: true, parentConsent: age < 16, healthTab: false, wear: { color: "panda", hat: "korona" }, petName: "Bambus" });
  assert.equal(on.status, 200, JSON.stringify(on.data));
  return { call, id: u._id };
}
const letter = (text: string, more = {}) => ({ text, sign: "Ala", paper: "morze", ...more });

test("butelkę otwiera ktoś bez konta, a nadawca widzi, że ją otwarto", async () => {
  const { call, id } = await person("ala");
  const me = (await call("GET", "/me")).data;
  assert.deepEqual([me.wear.color, me.wear.hat, me.pet], ["panda", "brak", { name: "Bambus", bond: 0 }], "na start odmiana i imię, bez zamkniętych rzeczy");
  const sent = (await call("POST", "/bottles", letter("Dziękuję, że jesteś."))).data;
  assert.equal(sent.support, false);
  assert.equal(bottleId(`#butelka=${sent.id}`), sent.id);
  const peek = await stranger("POST", "/bottle/peek", { id: sent.id });
  assert.deepEqual(Object.keys(peek.data).sort(), ["paper", "sent", "sign", "wear"], "przed otwarciem nie widać treści ani konta");
  assert.equal((await call("GET", "/bottles")).data[0].opened, null, "samo zajrzenie nie otwiera");
  const open = await stranger("POST", "/bottle/open", { id: sent.id });
  assert.deepEqual([open.data.text, open.data.wear.color, open.data.worry], ["Dziękuję, że jesteś.", "panda", false]);
  assert.ok(!JSON.stringify(open.data).includes(id) && !/ala@/.test(JSON.stringify(open.data)));
  assert.ok((await call("GET", "/bottles")).data[0].opened);
  assert.equal((await call("GET", "/export")).data.butelki.length, 1);
  assert.equal((await stranger("GET", "/bottles")).status, 401);
});
test("zatopiona, zgłoszona i przeterminowana butelka już się nie otworzy", async () => {
  const { call } = await person("ola"), other = await person("ela"), send = async () => (await call("POST", "/bottles", letter("Hej!"))).data.id as string, status = async (id: string) => (await stranger("POST", "/bottle/open", { id })).status;
  const one = await send();
  await other.call("DELETE", `/bottles/${one}`);
  assert.equal(await status(one), 200, "cudzej butelki nie da się zatopić");
  await call("DELETE", `/bottles/${one}`);
  assert.equal(await status(one), 404);
  const kept = await db.collection<any>("bottles").findOne({ _id: one });
  assert.deepEqual([kept.text, kept.sign], ["", ""], "treść znika od razu");
  const two = await send();
  await db.collection<any>("bottles").updateOne({ _id: two }, { $set: { expires_at: new Date(Date.now() - 1000) } });
  assert.equal(await status(two), 404);
  for (let i = 0; i < 3; i++) { const id = await send(); await stranger("POST", "/bottle/report", { id }); assert.equal(await status(id), 404); }
  assert.equal((await call("POST", "/bottles", letter("Kolejna"))).status, 403, "po trzech zgłoszeniach koniec");
  assert.equal((await stranger("POST", "/bottle/open", { id: { $ne: null } })).status, 404);
});
test("do butelki nie wpadną groźby, linki ani więcej listów niż limit", async () => {
  const { call, id } = await person("iga"), teen = await person("mia", 14);
  assert.equal((await call("POST", "/bottles", letter("Jeszcze pożałujesz"))).status, 422);
  assert.equal((await call("POST", "/bottles", letter("Sama nie wiem co"))).status, 503, "bez jasnej oceny list nie płynie");
  assert.equal((await call("POST", "/bottles", letter("Wejdź na www.zla-strona.pl"))).status, 400);
  assert.equal((await teen.call("POST", "/bottles", letter("Zadzwoń: 600 700 800"))).status, 400);
  assert.equal((await call("POST", "/bottles", letter("x", { paper: "constructor" }))).status, 400);
  assert.equal((await call("GET", "/bottles")).data.length, 0);
  const sad = (await call("POST", "/bottles", letter("Nie chcę już żyć"))).data;
  assert.equal(sad.support, true);
  assert.equal((await stranger("POST", "/bottle/open", { id: sad.id })).data.worry, true);
  await db.collection<any>("bottles").insertMany(Array.from({ length: BOTTLES_DAILY }, (_, i) => ({ _id: `stara-${id}-${i}`, user_id: id, text: "", sunk: true, sent_at: new Date(), expires_at: new Date(Date.now() + 864e5) })));
  assert.equal((await call("POST", "/bottles", letter("Jeszcze jedna"))).status, 429);
  assert.equal(bottleTrouble("Spotkajmy się o 18.30. Mam ochotę na lody, no i na spacer.", true), "");
});
test("karty na imprezę: talie bez powtórek, dorośli mają więcej, a Luna dopisuje na temat", async () => {
  for (const minor of [true, false]) { const all = deal(DECK_IDS, 500, minor); assert.equal(new Set(all.map((c) => c.text)).size, all.length); assert.equal(all.some((c) => DECKS[c.deck].grown?.some((g) => (typeof g === "string" ? g : g[0]) === c.text)), !minor); }
  assert.equal(deal(["who", "dare"], 10, true).filter((c) => c.deck === "who").length, 5);
  assert.ok(deal(["who"], 1, true, [{ deck: "who", text: "Kto z nas ma katar?" }])[0].text.includes("katar"), "karty Luny idą pierwsze");
  assert.ok(DECK_IDS.every((d) => !/wódk|piw[oa]|alkohol|seks|całuj/i.test(JSON.stringify(DECKS[d]))));
  assert.deepEqual(podium([{ score: 2 }, { score: 5 }, { score: 5 }]).map((p) => p.place), [1, 1, 3]);
  const { call } = await person("Zenobia");
  const cards = await call("POST", "/party/cards", { theme: "rejs po Mazurach" });
  assert.deepEqual(cards.data.map((c: any) => c.deck), ["who", "talk", "dare", "charades"]);
  assert.ok(!requests.at(-1).messages.some((m: any) => /zenobia/i.test(m.content)), "do modelu idzie tylko temat");
  assert.equal((await call("POST", "/party/cards", { theme: "wódka" })).status, 422);
  assert.equal((await stranger("POST", "/party/cards", { theme: "morze" })).status, 401);
});
