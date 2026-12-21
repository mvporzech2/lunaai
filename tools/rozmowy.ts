// Próbne rozmowy z prawdziwym modelem, do oceny języka i stylu Luny: npm run rozmowy
// Osoby i historie są wymyślone, a baza działa tylko w pamięci.
import { MongoMemoryServer } from "mongodb-memory-server";
import * as db from "../server/db.ts";
import { chat } from "../server/ai.ts";
import type { Message } from "../shared/types.ts";

const TALKS: { gender: "female" | "male"; age: number; says: string[] }[] = [
  { gender: "female", age: 24, says: ["Hej, co tam?", "pokłóciłam się z mamą, bo według niej za rzadko dzwonię", "no w sumie ma trochę racji, ale wkurza mnie ten ton", "chyba zadzwonię do niej jutro"] },
  { gender: "male", age: 16, says: ["siema, mam jutro sprawdzian z fizyki i nic nie umiem", "wytłumacz mi o co chodzi z drugą zasadą dynamiki", "a czemu w windzie czuję się cięższy?"] },
  { gender: "female", age: 15, says: ["jak działa cykl miesiączkowy? wytłumacz", "a czemu wtedy boli brzuch", "ok dzięki"] },
  { gender: "male", age: 31, says: ["szef dał mi więcej obowiązków bez podwyżki, co robić", "boję się że mnie zwolni jak zapytam", "która jest godzina i jaki dziś dzień? ile zostało do wigilii?"] },
  { gender: "female", age: 28, says: ["rzucił mnie chłopak po 4 latach", "nie wiem jak mam teraz normalnie funkcjonować", "z innej beczki: czym się różni kredyt o stałej i zmiennej stopie?"] },
];
const mongo = await MongoMemoryServer.create();
await db.connect(mongo.getUri(), "rozmowy");
const today = new Date().toLocaleDateString("sv", { timeZone: "Europe/Warsaw" });
const results = await Promise.all(TALKS.map(async ({ gender, age, says }, n) => {
  const u = await db.upsertUser(`r${n}`, `r${n}@test`, null, "Test");
  await db.saveOnboarding(u._id, { name: gender === "female" ? "Ola" : "Kuba", gender, age, height: 170, relationship: "single", parentConsent: true, look: {}, healthTab: false });
  const history: Message[] = [], lines = [`\n######## ${gender}, ${age} lat`];
  for (const content of says) {
    history.push({ id: "", role: "user", content, meta: {} });
    const { text } = await chat(await db.getUser(u._id), history, today, { text() {}, action() {}, support() {} }, AbortSignal.timeout(120_000)).catch((e) => ({ text: `BŁĄD: ${e.message}` }));
    history.push({ id: "", role: "assistant", content: text, meta: {} });
    lines.push(`\n> ${content}\n${text}`);
  }
  return lines.join("\n");
}));
console.log(results.join("\n"));
await db.close();
await mongo.stop();
