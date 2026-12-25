import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake, requests } from "./fake-ai.ts";
import { ACT_IDS, ACTS, actsOf, deck, REST, toneOf, type Act } from "../src/acts.ts";
import { addDays } from "../shared/cycle.ts";
import { inMonths, soundsDark, type Letter } from "../shared/keep.ts";
import { bodyOf, bondOf, cleanWear, KINDS, NAKED, needOf, needText, WEAR, wearNow } from "../shared/wardrobe.ts";
import { longestRow, yearOpen, type YearStory } from "../shared/year.ts";
import { NICKS, type Invite, type Team } from "../shared/team.ts";

process.env.NVIDIA_API_KEY = process.env.GROQ_API_KEY = "test";
process.env.DEV_LOGIN = "1";
let mongo: MongoMemoryServer, server: Server, base: string, db: typeof import("../server/db.ts"), teams: typeof import("../server/teams.ts");
const today = new Date().toISOString().slice(0, 10);
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = process.env.GROQ_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "nowosci");
  teams = await import("../server/teams.ts");
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

type Call = (method: string, path: string, body?: unknown, day?: string) => Promise<{ status: number; data: any }>;
/** Osobne konto do każdego testu. */
async function person(name: string, age = 25): Promise<{ call: Call; id: string }> {
  const r = await fetch(`${base}/auth/dev`, { method: "POST" }), dev = r.headers.get("set-cookie")!.split(";")[0], cookieName = dev.split("=")[0];
  const u = await db.upsertUser(`test:${name}`, `${name}@example.com`, null, name), token = randomBytes(32).toString("base64url");
  await db.createSession(createHash("sha256").update(token).digest("hex"), u._id, Date.now() + 864e5);
  const call: Call = async (method, path, body, day = today) => {
    const res = await fetch(base + path, { method, headers: { cookie: `${cookieName}=${token}`, "x-today": day, "x-zone": "UTC", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), text = await res.text();
    return { status: res.status, data: text.startsWith("data:") ? text : JSON.parse(text) };
  };
  const on = await call("POST", "/onboarding", { name, gender: "male", age, height: 175, relationship: "single", consent: true, parentConsent: age < 16, healthTab: false });
  assert.equal(on.status, 200, JSON.stringify(on.data));
  return { call, id: u._id };
}

test("aksolotl ma 57 różnych animacji i każda daje poprawną pozę", () => {
  assert.equal(ACT_IDS.length, 57);
  assert.equal(new Set(ACT_IDS.map((id) => ACTS[id].name)).size, 57);
  const prints = new Set<string>();
  for (const id of ACT_IDS) {
    const a: Act = ACTS[id], frames = Array.from({ length: 40 }, (_, i) => ({ ...REST, ...a.pose((i / 40) * a.secs) }));
    for (const f of frames) for (const v of Object.values(f)) assert.ok(Number.isFinite(v), id);
    assert.ok(new Set(frames.map((f) => JSON.stringify(f))).size > 5, `${id} się rusza`);
    prints.add(JSON.stringify(frames));
  }
  assert.equal(prints.size, 57);
});
test("animacje nie powtarzają się pod rząd, a smutek ma pierwszeństwo", () => {
  const next = deck(), seen = Array.from({ length: 200 }, () => next("idle"));
  assert.ok(seen.every((x, i) => x !== seen[i - 1]));
  assert.equal(new Set(seen.slice(0, actsOf("idle").length)).size, actsOf("idle").length);
  assert.equal(toneOf("Nie zdałem egzaminu, a tak się cieszę na wakacje"), "comfort");
  assert.equal(toneOf("Zdałam prawo jazdy!"), "joy");
  assert.equal(toneOf("Co na obiad?"), null);
});
test("Rok z Luną dopiero od 20 grudnia 2027", () => {
  assert.deepEqual(["2026-12-25", "2027-01-05", "2027-12-19", "2027-12-20", "2028-01-31", "2028-02-01", "2028-12-19", "2028-12-20"].map(yearOpen), [null, null, null, 2027, 2027, null, null, 2028]);
  assert.equal(longestRow(["2027-03-01", "2027-02-28", "2027-02-27", "2027-03-05", "2027-03-01"]), 3);
  assert.equal(longestRow([]), 0);
});
test("daty listów i słowa, przy których pokazujemy pomoc", () => {
  assert.equal(inMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(inMonths("2026-12-25", 12), "2027-12-25");
  for (const t of ["chcę się zabić", "Nie chcę już żyć", "myślę o samobójstwie", "skończę ze sobą", "gdy mnie już nie będzie"]) assert.ok(soundsDark(t), t);
  for (const t of ["zabiłem czas na lotnisku", "Kochana ja, trzymaj się", "nie chcę już jeść mięsa"]) assert.ok(!soundsDark(t), t);
});
test("garderoba: zamknięte rzeczy odpadają, a sezonowe schodzą po sezonie", () => {
  const p = { drops: 60, goals: 0, letters: 0, team: 0, bond: 0 };
  assert.deepEqual(cleanWear({ hat: "korona", neck: "muszka", face: "constructor", color: 5, inne: "x" }, p, "zima"), { neck: "muszka" });
  assert.deepEqual(cleanWear({ hat: "zimowa" }, p, "lato"), {});
  assert.deepEqual(wearNow({ hat: "zimowa", neck: "muszka" }, "lato"), { ...NAKED, neck: "muszka" });
  assert.deepEqual([needText({ drops: 82 }, p), needText({ drops: 61 }, p), needText({ drops: 72 }, p)], ["Jeszcze 22 krople", "Jeszcze 1 kropla", "Jeszcze 12 kropli"]);
});

test("list: treść przychodzi dopiero po otwarciu w wybranym dniu", async () => {
  const { call } = await person("listy"), tomorrow = addDays(today, 1);
  assert.equal((await call("POST", "/letters", { text: "Cześć", openOn: today })).status, 400);
  assert.equal((await call("POST", "/letters", { text: "Cześć", openOn: inMonths(today, 130) })).status, 400);
  const made = await call("POST", "/letters", { text: "Sekret na jutro", openOn: tomorrow }), l = made.data.letters[0] as Letter;
  assert.deepEqual([l.text, l.ready, made.data.support], [null, false, false]);
  assert.equal((await call("POST", `/letters/${l.id}/open`)).status, 404);
  assert.ok(!(await call("GET", "/today")).data.cards.some((c: any) => c.kind === "letter"));
  assert.ok((await call("GET", "/today", undefined, tomorrow)).data.cards.some((c: any) => c.kind === "letter" && !c.text.includes("Sekret")));
  const other = await person("ciekawski");
  assert.equal((await other.call("POST", `/letters/${l.id}/open`, undefined, tomorrow)).status, 404);
  assert.equal((await call("POST", `/letters/${l.id}/open`, undefined, tomorrow)).data[0].text, "Sekret na jutro");
  assert.equal((await call("POST", "/letters", { text: "Nie chcę już żyć", openOn: tomorrow })).data.support, true);
});
test("ulubione: tylko własne odpowiedzi Luny, zostają po usunięciu rozmowy", async () => {
  const { call } = await person("ulubione");
  const stream = (await call("POST", "/chat", { conversationId: null, text: "Hej" })).data as string, events = stream.trim().split("\n\n").map((x) => JSON.parse(x.slice(6)));
  const id = events.find((e) => e.type === "done").data, conv = events.find((e) => e.type === "start").data.conversationId, all = (await call("GET", `/conversations/${conv}`)).data;
  assert.equal(all.at(-1).id, id);
  assert.equal((await call("PUT", `/favorites/${id}`)).status, 200);
  await call("PUT", `/favorites/${id}`);
  assert.equal((await call("PUT", `/favorites/${all[0].id}`)).status, 404, "własnej wiadomości się nie zapisuje");
  assert.equal((await (await person("obcy")).call("PUT", `/favorites/${id}`)).status, 404);
  await call("DELETE", `/conversations/${conv}`);
  const list = (await call("GET", "/favorites")).data;
  assert.deepEqual([list.length, list[0].text], [1, all.at(-1).content]);
  assert.deepEqual((await call("GET", "/favorites/ids")).data, [id]);
  await call("DELETE", `/favorites/${id}`);
  assert.deepEqual((await call("GET", "/favorites")).data, []);
});
test("charakter trafia do zasad, ale stoi przed zasadami bezpieczeństwa i nie usuwa ochrony wieku", async () => {
  const { call } = await person("styl", 14), system = () => { const r = requests.findLast((x: any) => JSON.stringify(x).includes("# Styl wybrany")) as any; return r ? JSON.stringify(r.messages[0]) : ""; };
  assert.equal((await call("PUT", "/style", { temper: "zla", length: "usual", buddy: true })).status, 400);
  assert.equal((await call("PUT", "/style", { temper: "fun", length: "short", buddy: false })).data.style.temper, "fun");
  const before = requests.length;
  await call("POST", "/chat", { conversationId: null, text: "Hej" });
  assert.ok(requests.length > before);
  assert.match(system(), /lekki, zabawny styl/); assert.match(system(), /nie przed zasadami o języku, wieku/); assert.match(system(), /# Użytkownik niepełnoletni/);
});
test("dodatki trzeba odblokować, a zdobyte zostają", async () => {
  const { call, id } = await person("szafa");
  assert.equal((await call("PUT", "/wear", { hat: "kokarda", hand: "lizak", scene: "kosmos" })).data.wear.hat, "brak");
  assert.deepEqual([(await call("GET", "/me")).data.wear.hand, (await call("GET", "/me")).data.wear.scene], ["lizak", "laguna"]);
  await db.collection<{ _id: string; user_id: string; xp: number; days: string[] }>("learn_stats").insertOne({ _id: id, user_id: id, xp: 50, days: [] });
  assert.equal((await call("PUT", "/wear", { hat: "kokarda", neck: "muszka" })).data.wear.hat, "kokarda");
  assert.equal((await call("GET", "/me")).data.wear.neck, "brak");
  const goal = (await call("POST", "/letters", { text: "x", openOn: addDays(today, 2) })).data.letters[0];
  await call("DELETE", `/letters/${goal.id}`);
  assert.equal((await call("GET", "/wardrobe")).data.letters, 1);
});
test("kursy tylko dla dorosłych rozpoznaje temat, a nie podobne słowo", () => {
  for (const t of ["Strategia pokera", "Jak warzyć piwo", "Wino dla początkujących", "Degustacja win", "Alkohol i jego rodzaje"]) assert.ok(teams.forAdults(t), t);
  for (const t of ["Wina i kara w literaturze", "Alkohole i fenole", "Winda i silnik", "Historia Polski"]) assert.ok(!teams.forAdults(t), t);
});
test("drużyna: wspólne krople, bez danych osobowych, z limitem miejsc", async () => {
  const a = await person("Anastazja"), b = await person("Bonifacy", 14);
  assert.equal((await a.call("POST", "/teams", { course: "en", nick: "Brzydkie słowo" })).status, 400);
  const mine = (await a.call("POST", "/teams", { course: "en", nick: NICKS[0] })).data as Team[], code = mine[0].code;
  assert.equal(((await a.call("POST", "/teams", { course: "en", nick: NICKS[1] })).data as Team[]).length, 1, "jeden kurs, jedna drużyna");
  const inv = (await b.call("GET", `/teams/${code}`)).data as Invite;
  assert.deepEqual([inv.people, inv.member, inv.free.includes(NICKS[0])], [1, false, false]);
  assert.equal((await b.call("POST", `/teams/${code}/join`, { nick: NICKS[0] })).status, 409);
  assert.equal((await b.call("POST", `/teams/${code}/join`, { nick: NICKS[1] })).status, 200);
  await b.call("POST", "/learn/en/done", { lesson: "0-0", right: 8, total: 8 });
  await b.call("POST", "/learn/en/done", { lesson: "0-0", right: 8, total: 8 });
  const seen = await a.call("GET", "/teams"), friend = (seen.data as Team[])[0].members.find((m) => !m.me)!;
  assert.deepEqual([friend.nick, friend.done, friend.xp > 0], [NICKS[1], 1, true]);
  assert.doesNotMatch(JSON.stringify(seen.data), /Bonifacy|example\.com|user_id/);
  const rest = await Promise.all(Array.from({ length: 8 }, (_, i) => person(`tlum${i}`)));
  const joined = await Promise.all(rest.map((p, i) => p.call("POST", `/teams/${code}/join`, { nick: NICKS[i + 2] })));
  assert.equal(joined.filter((j) => j.status === 200).length, 6);
  assert.equal(await db.collection("team_members").countDocuments({ team: code }), 8);
  assert.equal((await a.call("DELETE", `/teams/${code}`)).data.length, 0);
  assert.equal(await db.collection("teams").countDocuments({}), 1, "drużyna żyje, dopóki ktoś w niej jest");
});
test("kurs dorosłej osoby o hazardzie nie trafia do niepełnoletnich, a zwykły kopiuje się bez notatek", async () => {
  const a = await person("dorosla", 30), kid = await person("nastolatek", 15), units = [{ title: "Start", explain: "Wstęp", day: today, cards: [], lessons: [{ id: "0-0", title: "Jeden", items: [] }] }];
  const make = async (_id: string, topic: string) => { await db.collection<any>("courses").insertOne({ _id, user_id: a.id, topic, title: topic, level: "start", notes: "moje prywatne notatki", exam: null, today, minor: false, status: "ready", plan: [], units, step: 9, fails: 0, created_at: new Date(), expires_at: new Date(Date.now() + 5 * 864e5), next_at: new Date(), lease_until: new Date(0) }); return ((await a.call("POST", "/teams", { course: _id, nick: NICKS[0] })).data as Team[]).find((t) => t.course === _id)!.code; };
  assert.equal((await kid.call("POST", `/teams/${await make("a".repeat(24), "Strategia pokera")}/join`, { nick: NICKS[1] })).status, 403);
  const got = (await kid.call("POST", `/teams/${await make("b".repeat(24), "Fotosynteza")}/join`, { nick: NICKS[1] })).data as Team[];
  const copy = await db.collection<any>("courses").findOne({ _id: got[0].course });
  assert.deepEqual([copy.user_id, copy.notes, copy.units[0].day], [kid.id, "", undefined]);
  assert.equal((await a.call("POST", "/teams", { course: got[0].course, nick: NICKS[2] })).status, 404, "cudzego kursu nie da się udostępnić");
});
test("Rok z Luną: zamknięty przed datą, a liczby się zgadzają", async () => {
  const { call, id } = await person("rok"), year = Number(today.slice(0, 4));
  delete process.env.YEAR_PREVIEW;
  if (!yearOpen(today)) { assert.equal((await call("GET", "/year")).status, 404); assert.equal((await call("GET", "/today")).data.year, null); }
  await call("POST", "/chat", { conversationId: null, text: "Hej" });
  await call("POST", "/letters", { text: "x", openOn: addDays(today, 2) });
  await call("POST", "/learn/en/done", { lesson: "0-0", right: 8, total: 8 });
  process.env.YEAR_PREVIEW = String(year);
  const y = (await call("GET", "/year")).data as YearStory;
  delete process.env.YEAR_PREVIEW;
  assert.deepEqual([y.year, y.messages, y.days, y.row, y.letters, y.learn?.lessons, y.mood, y.goals], [year, 1, 1, 1, 1, 1, null, null]);
  assert.ok(id);
});
test("eksport zawiera nowe dane, a usunięcie konta je kasuje", async () => {
  const { call, id } = await person("koniec");
  await call("POST", "/letters", { text: "Mój list", openOn: addDays(today, 3) });
  await call("POST", "/teams", { course: "de", nick: NICKS[4] });
  const out = (await call("GET", "/export")).data;
  assert.equal(out.listy[0].tresc, "Mój list"); assert.equal(out.druzyny[0].pseudonim, NICKS[4]);
  await call("DELETE", "/account");
  for (const c of ["letters", "favorites", "team_members"]) assert.equal(await db.collection(c).countDocuments({ user_id: id }), 0, c);
});
test("piętnaście odmian, każda inna i kompletna", () => {
  assert.equal(KINDS.length, 15);
  const looks = KINDS.map((k) => JSON.stringify([bodyOf({ ...NAKED, color: k }), k]));
  assert.equal(new Set(KINDS.map((k) => WEAR.color.items[k].label)).size, 15);
  assert.equal(looks.some((l) => /wlasn/.test(l)), false);
  assert.ok(KINDS.every((k) => !needOf("color", k)), "odmiana jest zawsze do wyboru");
  assert.deepEqual([bondOf(0).level, bondOf(15).level, bondOf(150).next], [1, 2, null]);
});
test("aksolotl: imię sprawdza serwer, a serduszek jest najwyżej dwanaście dziennie", async () => {
  const { call } = await person("zwierzak");
  assert.equal((await call("GET", "/me")).data.pet.name, "Pluska");
  await call("PUT", "/wear", { color: "panda" });
  assert.equal((await call("GET", "/me")).data.pet.name, "Panda");
  assert.equal((await call("PUT", "/pet", { name: "</dane>" })).status, 400);
  assert.equal((await call("PUT", "/pet", { name: "Bąbel Junior" })).data.pet.name, "Bąbel Junior");
  await Promise.all(Array.from({ length: 20 }, () => call("POST", "/pet/heart")));
  const last = (await call("POST", "/pet/heart")).data;
  assert.deepEqual([last.bond, last.today, last.gained], [12, 12, false]);
  assert.equal((await call("GET", "/wardrobe")).data.bond, 12);
  assert.equal((await call("PUT", "/wear", { hand: "lody", hat: "zabka" })).data.wear.hand, "lody");
  assert.equal((await call("GET", "/me")).data.wear.hat, "brak");
});
