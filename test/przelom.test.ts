import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import { fake, requests, verdict } from "./fake-ai.ts";
import { parseBlock, pieces, readable } from "../shared/blocks.ts";
import { addDays } from "../shared/cycle.ts";
import { dealPairs, drawWord, known, mark, WORDS } from "../shared/games.ts";
import { mockTest, NOTES_MAX, pickNotes, type Exercise } from "../shared/learn.ts";
import { PdfError, pdfText } from "../shared/pdf.ts";
import { basicSteps, goodSteps, planCards, type Plan } from "../shared/plans.ts";
import { bestVoice, bites, forEars, sentences } from "../shared/speech.ts";

process.env.NVIDIA_API_KEY = process.env.GROQ_API_KEY = "test";
process.env.DEV_LOGIN = "1"; process.env.LEARN_MIN_MS = "0";
let mongo: MongoMemoryServer, server: Server, base: string, db: typeof import("../server/db.ts");
const today = new Date().toISOString().slice(0, 10), JPG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  process.env.NVIDIA_BASE_URL = process.env.GROQ_BASE_URL = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  mongo = await MongoMemoryServer.create();
  db = await import("../server/db.ts");
  await db.connect(mongo.getUri(), "przelom");
  server = (await import("../server/app.ts")).app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { fake.closeAllConnections(); fake.close(); server.closeAllConnections(); server.close(); await db.close(); await mongo.stop(); });

type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; data: any }>;
async function person(name: string, age = 25): Promise<Call> {
  const r = await fetch(`${base}/auth/dev`, { method: "POST" }), cookieName = r.headers.get("set-cookie")!.split(";")[0].split("=")[0];
  const u = await db.upsertUser(`test:${name}`, `${name}@example.com`, null, name), token = randomBytes(32).toString("base64url");
  await db.createSession(createHash("sha256").update(token).digest("hex"), u._id, Date.now() + 864e5);
  const call: Call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { cookie: `${cookieName}=${token}`, "x-today": today, "x-zone": "UTC", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), text = await res.text();
    return { status: res.status, data: text.startsWith("data:") ? text.split("\n\n").filter(Boolean).map((p) => JSON.parse(p.slice(6))) : JSON.parse(text) };
  };
  const on = await call("POST", "/onboarding", { name, gender: "male", age, height: 175, relationship: "single", consent: true, parentConsent: age < 16, healthTab: false });
  assert.equal(on.status, 200, JSON.stringify(on.data));
  return call;
}
type Event = { type: string; data: any };
const say = async (call: Call, text: string, more: object = {}) => { const r = await call("POST", "/chat", { conversationId: null, text, ...more }); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data as Event[]; };
const conv = (e: Event[]) => e.find((x) => x.type === "start")!.data.conversationId as string;
/** Instrukcja, którą model dostał razem z ostatnią strumieniowaną odpowiedzią. */
const prompt = () => JSON.stringify(requests.findLast((r) => r.stream)!.messages.filter((m: any) => m.role === "system"));

// ---------- bloki ----------
const F = "```";
test("bloki czytają się z tekstu, a zepsuty blok zostaje zwykłym tekstem", () => {
  assert.deepEqual(parseBlock("lista", "Na wyjazd\n- [ ] woda\n* **mapa**\n1. buty"), { kind: "lista", title: "Na wyjazd", items: ["woda", "mapa", "buty"] });
  assert.deepEqual(parseBlock("quiz", "? 2 + 2?\n- 3\n+ 4\n= Tak.\n? Bez dobrej\n- a\n- b\n? Dwie dobre\n+ a\n+ b"), { kind: "quiz", questions: [{ q: "2 + 2?", options: ["3", "4"], answer: 1, why: "Tak." }] });
  assert.deepEqual(parseBlock("wykres", "Sen | godziny\nPon: 7,5\nWt: 6 godzin"), { kind: "wykres", title: "Sen", unit: "godziny", bars: [{ label: "Pon", value: 7.5 }, { label: "Wt", value: 6 }] });
  assert.deepEqual(parseBlock("wykres", "Pon: 7\nWt: 6"), { kind: "wykres", title: "", unit: "", bars: [{ label: "Pon", value: 7 }, { label: "Wt", value: 6 }] });
  assert.equal(parseBlock("wykres", "Sen\nPon: dużo\nWt: 6"), null);
  assert.equal(parseBlock("porownanie", "| a | b |\n| x | y |"), null);
  assert.equal((parseBlock("kroki", "Równanie\n# Co wiemy\nx + 1 = 2\n# Wynik\nx = 1") as any).steps.length, 2);
  const broken = pieces(`Hej.\n\n${F}wykres\nSen\nPon: dużo\n${F}\nKoniec.`);
  assert.deepEqual(broken.map((p) => "text" in p), [true, true, true]);
  assert.ok(!JSON.stringify(broken).includes(F));
});
test("blok w trakcie pisania pokazuje się jako przygotowywany, a numery się nie przesuwają", () => {
  const all = `Wstęp.\n\n${F}lista\nA\n- b\n${F}\n\nŚrodek.\n\n${F}quiz\n? Co?\n- x\n+ y\n${F}`;
  for (let i = 0; i <= all.length; i++) for (const p of pieces(all.slice(0, i), true)) if ("text" in p) assert.ok(!/lista|quiz|\?/.test(p.text), p.text);
  assert.deepEqual(pieces(all.slice(0, 20), true).at(-1), { making: "lista" });
  assert.deepEqual(pieces(all).map((p) => ("n" in p ? p.n : "t")), ["t", 0, "t", 1]);
  assert.equal(readable(all), "Wstęp.\n\nA\n• b\n\nŚrodek.\n\nCo?\n• x\n• y");
  assert.equal(readable(`Kod:\n${F}js\nconst a = 1\n${F}`), `Kod:\n${F}js\nconst a = 1\n${F}`);
});
test("odpowiedź z blokiem przechodzi korektę bez zmian w zapisie i zapamiętuje zaznaczenia", async () => {
  const call = await person("bloki"), e = await say(call, "Pomóż mi spakować plecak"), id = conv(e), text = e.filter((x) => x.type === "text").map((x) => x.data).join("");
  const [, reply] = (await call("GET", `/conversations/${id}`)).data;
  assert.ok(pieces(reply.content).some((p) => "block" in p && p.block.kind === "lista"), text);
  assert.ok(!requests.some((r) => /korektorką/.test(r.messages[0].content) && JSON.stringify(r.messages.at(-1)).includes("butelka wody")));
  assert.equal((await call("PUT", `/messages/${reply.id}/ticks`, { block: 0, picked: [0, 2] })).status, 200);
  assert.deepEqual((await call("GET", `/conversations/${id}`)).data[1].meta.ticks, { 0: [0, 2] });
  assert.equal((await call("PUT", `/messages/${reply.id}/ticks`, { block: "x.y", picked: [] })).status, 400);
  assert.equal((await (await person("obcy"))("PUT", `/messages/${reply.id}/ticks`, { block: 0, picked: [] })).status, 404);
  const found = (await call("POST", "/search", { q: "butelka" })).data;
  assert.ok(JSON.stringify(found).includes("butelka") && !JSON.stringify(found).includes(F), JSON.stringify(found));
});

// ---------- tryby, głos i zadania ----------
test("tryb zostaje przy rozmowie, a próba rozmowy nie zapisuje faktów", async () => {
  const call = await person("tryby"), id = conv(await say(call, "Mój chłopak Kuba", { mode: "rehearse" }));
  assert.match(prompt(), /Próba rozmowy/);
  assert.equal((await call("GET", "/conversations")).data[0].mode, "rehearse");
  const names = requests.filter((r) => r.tools).at(-1).tools.map((t: any) => t.function.name).sort();
  assert.deepEqual(names, ["set_teen_mode", "show_support"]);
  assert.equal((await call("PUT", `/conversations/${id}/mode`, { mode: null })).status, 200);
  await call("POST", "/chat", { conversationId: id, text: "A teraz zwyczajnie" });
  assert.doesNotMatch(prompt(), /Tryb tej rozmowy/);
  assert.equal((await call("PUT", `/conversations/${id}/mode`, { mode: "flirt" })).status, 400);
});
test("rozmowa na głos jest krótka i bez korekty", async () => {
  const call = await person("glos"), before = requests.filter((r) => /korektorką/.test(r.messages[0].content)).length;
  await say(call, "Cześć Luna", { voice: true });
  assert.match(prompt(), /Rozmowa na głos/);
  assert.equal(requests.filter((r) => /korektorką/.test(r.messages[0].content)).length, before);
});
test("zdjęcie zadania dostaje wskazówkę do tłumaczenia krok po kroku", async () => {
  const call = await person("zadanie", 15);
  const e = await say(call, "Wytłumacz mi to zadanie krok po kroku", { photo: JPG, task: true });
  assert.match(prompt(), /zdjęcie zadania/);
  const [, reply] = (await call("GET", `/conversations/${conv(e)}`)).data;
  assert.ok(pieces(reply.content).some((p) => "block" in p && p.block.kind === "kroki"));
  await say(call, "Zobacz to", { photo: JPG });
  assert.doesNotMatch(prompt(), /chce je zrozumieć/);
});
test("zdania do czytania na głos dzielą się w dobrych miejscach", () => {
  const a = sentences("Cześć! Mam np. pomysł. Dalej", 0, false);
  assert.deepEqual(a.ready, ["Cześć!", "Mam np. pomysł."]);
  assert.deepEqual(sentences("Cześć! Mam np. pomysł. Dalej", a.to, true).ready, ["Dalej"]);
  assert.equal(forEars("**Mama:** _no_ dobrze 😊 [link](https://a.pl)"), "Mama: no dobrze link");
  const long = "Najpierw robimy jedno, potem drugie, ".repeat(12), cut = bites(long);
  assert.ok(cut.length > 1 && cut.every((b) => b.length <= 180));
  assert.equal(cut.join(" ").replace(/\s+/g, " "), long.trim());
  assert.equal(bestVoice([{ lang: "en-US", name: "A" }, { lang: "pl_PL", name: "Adam" }, { lang: "pl-PL", name: "Microsoft Zofia Online (Natural)" }])?.name, "Microsoft Zofia Online (Natural)");
  assert.equal(bestVoice([{ lang: "de-DE", name: "A" }]), null);
});

// ---------- plany ----------
test("kroki planu mieszczą się między dziś a dniem wydarzenia", () => {
  const good = goodSteps([{ date: "2020-01-01", text: "a" }, { date: "2030-01-01", text: "b" }, { date: "2026-05-02", text: "A" }], "2026-05-01", "2026-05-05");
  assert.deepEqual(good, [{ date: "2026-05-01", text: "a" }, { date: "2026-05-05", text: "b" }]);
  for (let n = 0; n < 40; n++) { const end = addDays("2026-05-01", n), s = basicSteps("2026-05-01", end); assert.ok(s.length && s.every((x, i) => x.date >= "2026-05-01" && x.date <= end && (!i || x.date >= s[i - 1].date)), `${n}`); }
  const plan: Plan = { id: "p", title: "Test", date: "2026-05-05", simple: false, steps: [{ id: "1", date: "2026-05-01", text: "a", done: true }, { id: "2", date: "2026-05-02", text: "b", done: false }] };
  assert.deepEqual(planCards([plan], "2026-05-01"), []);
  assert.equal(planCards([plan], "2026-05-03")[0].text, "Test: b");
  assert.deepEqual(planCards([plan], "2026-05-06"), []);
});
test("Luna sama układa plan, przypomnienie, cel i nastrój", async () => {
  const call = await person("plany");
  const action = (e: Event[]) => e.filter((x) => x.type === "action").map((x) => x.data);
  const [made] = action(await say(call, "Mam sprawdzian z historii za cztery dni"));
  assert.equal(made.kind, "todo");
  let [plan] = (await call("GET", "/plans")).data as Plan[];
  assert.equal(plan.id, made.id);
  assert.deepEqual(plan.steps.map((s) => s.date), [today, addDays(today, 3), addDays(today, 4)]);
  assert.ok((await call("GET", "/learn")).data.exams.some((x: any) => x.title === "Sprawdzian z historii"));
  const card = (await call("GET", "/today")).data.cards.find((c: any) => c.kind === "task");
  assert.match(card.text, /rozbiorach/);
  [plan] = (await call("PUT", `/plans/${card.id}/steps/${card.step}`, { done: true })).data;
  assert.equal(plan.steps[0].done, true);
  assert.ok(!(await call("GET", "/today")).data.cards.some((c: any) => c.kind === "task"));
  // Drugi raz to samo niczego nie zmienia i nie zeruje postępu.
  assert.deepEqual(action(await say(call, "Mam sprawdzian z historii za cztery dni")), []);
  assert.equal((await call("GET", "/plans")).data[0].steps[0].done, true);
  assert.equal(action(await say(call, "przypomnij mi jutro o książce"))[0].kind, "todo");
  assert.equal(action(await say(call, "Chcę czytać codziennie"))[0].kind, "goal");
  assert.equal((await call("GET", "/goals")).data[0].title, "Czytać 10 minut");
  assert.equal(action(await say(call, "zapisz mój nastrój jako świetny"))[0].kind, "mood");
  assert.equal((await call("GET", "/today")).data.mood.score, 5);
  assert.equal((await call("GET", "/plans")).data.length, 2);
  assert.equal((await call("GET", "/export")).data.planyPrzygotowan.length, 2);
  assert.equal((await call("GET", "/today")).data.cards.filter((c: any) => c.kind === "task").length, 0);
});
test("plan da się dodać i usunąć samodzielnie, a cudzego nie widać", async () => {
  const call = await person("reczny"), other = await person("inny");
  assert.equal((await call("POST", "/plans", { title: "Wyjazd", date: addDays(today, -1) })).status, 400);
  const [plan] = (await call("POST", "/plans", { title: "Wyjazd", date: addDays(today, 10) })).data;
  assert.equal(plan.steps.length, 4);
  assert.equal((await call("POST", `/plans/${plan.id}/steps`, { text: "Kup bilet", date: today })).data[0].steps.length, 5);
  assert.equal((await other("POST", `/plans/${plan.id}/steps`, { text: "x", date: today })).status, 404);
  assert.deepEqual((await other("DELETE", `/plans/${plan.id}`)).data, []);
  assert.equal((await call("GET", "/plans")).data.length, 1);
  assert.deepEqual((await call("DELETE", `/plans/${plan.id}`)).data, []);
});

// ---------- notatki i PDF ----------
/** Mały PDF z tekstem zapisanym tak, jak robią to edytory: numery znaków i dołączona tabela liter. */
function pdf(lines: string[], extra = "") {
  const chars = [...new Set(lines.join(""))], hex = (n: number) => n.toString(16).padStart(4, "0");
  const cmap = `1 begincodespacerange <0000> <ffff> endcodespacerange ${chars.length} beginbfchar ${chars.map((c, i) => `<${hex(i + 1)}> <${hex(c.charCodeAt(0))}>`).join(" ")} endbfchar`;
  const page = `BT /F1 12 Tf 50 700 Td ${lines.map((l) => `<${[...l].map((c) => hex(chars.indexOf(c) + 1)).join("")}> Tj 0 -16 Td`).join(" ")} ET`;
  const parts: Buffer[] = [], put = (s: string | Buffer) => parts.push(typeof s === "string" ? Buffer.from(s, "latin1") : s);
  const stream = (n: number, s: string) => { const z = deflateSync(Buffer.from(s, "latin1")); put(`${n} 0 obj << /Filter /FlateDecode /Length ${z.length} >> stream\n`); put(z); put("\nendstream endobj\n"); };
  put(`%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n5 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 6 0 R >> endobj\n`);
  stream(4, page); stream(6, cmap); put(`trailer << /Root 1 0 R ${extra} >>`);
  return new Uint8Array(Buffer.concat(parts));
}
test("PDF oddaje polski tekst, a skan i plik z hasłem dają jasny komunikat", async () => {
  const lines = ["Fotosynteza zachodzi w chloroplastach.", "Żółć, źdźbło, gęś i ćma: ąęłńóśźż."];
  assert.equal(await pdfText(pdf(lines)), lines.join("\n"));
  await assert.rejects(pdfText(pdf(["krótko"])), /skan/);
  await assert.rejects(pdfText(pdf(lines, "/Encrypt 9 0 R")), /hasłem/);
  await assert.rejects(pdfText(new TextEncoder().encode("zwykły tekst")), PdfError);
});
test("notatki ze zdjęcia i pliku trafiają do formularza, ale nie do bazy", async () => {
  const call = await person("notatki", 15);
  const r = await call("POST", "/learn/read", { photo: JPG });
  assert.equal(r.data.topic, "Fotosynteza");
  assert.match(r.data.text, /^Rośliny zamieniają/);
  assert.equal((await call("POST", "/learn/read", { text: "Długi materiał o roślinach" })).data.topic, "Fotosynteza");
  assert.equal((await call("POST", "/learn/read", { text: "nic tu nie ma" })).status, 422);
  verdict.next = "SEXUAL";
  assert.equal((await call("POST", "/learn/read", { photo: JPG })).status, 422);
  verdict.next = "OK";
  assert.equal((await call("POST", "/learn/read", { photo: "data:text/html;base64,AAAA" })).status, 400);
  assert.equal((await call("GET", "/export")).data.zdjecia?.length ?? 0, 0);
  assert.equal((await call("POST", "/learn", { topic: "Fotosynteza", level: "some", notes: "a".repeat(NOTES_MAX + 1) })).status, 400);
  assert.equal((await call("POST", "/learn", { topic: "Fotosynteza", level: "some", notes: `${"Woda i światło w liściu. ".repeat(200)}` })).status, 200);
});
test("do działu trafiają pasujące notatki, a sprawdzian bierze pytania z każdego działu", () => {
  const notes = [..."abcdefghij"].map((c, i) => (i === 7 ? "Mitochondria produkują energię dla komórki." : `${c} `.repeat(150))).join("\n");
  const got = pickNotes(notes, "Mitochondrium i energia", 900);
  assert.ok(got.includes("Mitochondria") && got.length <= 900);
  assert.equal(pickNotes("krótkie", "x"), "krótkie");
  const ex = (q: string): Exercise => ({ type: "write", q, answers: ["a"], why: "" });
  const units = ["A", "B", "C"].map((u) => ({ lessons: [{ id: u, title: u, items: [...Array.from({ length: 6 }, (_, i) => ex(`${u}${i}`)), { type: "match", q: "m", pairs: [] } as Exercise] }] }));
  const t = mockTest(units, 9);
  assert.equal(new Set(t.map((e) => e.q)).size, 9);
  for (const u of "ABC") assert.equal(t.filter((e) => e.q.startsWith(u)).length, 3);
  assert.ok(mockTest(units, 50).every((e) => e.type !== "match"));
});

// ---------- gry ----------
test("gra w słowa liczy litery poprawnie i nie powtarza słów", () => {
  assert.ok(WORDS.length >= 80 && new Set(WORDS).size === WORDS.length);
  for (const w of WORDS) assert.match(w, /^[a-ząćęłńóśźż]{5}$/);
  assert.deepEqual(mark("lalka", "balon"), ["miss", "ok", "ok", "miss", "miss"]);
  assert.deepEqual(mark("domek", "domek"), Array(5).fill("ok"));
  assert.equal(known(["lalka", "balon"], "balon").l, "ok");
  assert.equal(drawWord(WORDS.slice(1)), WORDS[0]);
  assert.deepEqual(dealPairs(6).sort((a, b) => a - b), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});
