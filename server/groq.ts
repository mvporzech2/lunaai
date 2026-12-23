// Luna-1.5 Learn: osobny model tylko do kursów (openai/gpt-oss-120b w Groq). Dostaje temat, poziom i notatki z formularza,
// nigdy imienia, notatek z Informacji ani rozmów.
import OpenAI from "openai";
import { z } from "zod";

let client: OpenAI | undefined;
export const learnReady = () => !!process.env.GROQ_API_KEY;
/** Limit Groq: wracamy do pracy po tylu milisekundach. */
export class Busy extends Error { wait: number; constructor(wait: number) { super("limit Groq"); this.wait = wait; } }
/** Odpowiedź się nie zmieściła albo jest zepsuta: następna próba powinna prosić o mniej. */
export class TooLong extends Error {}
/** Błąd, którego ponawianie nie naprawi, np. zły klucz. */
export class Broken extends Error {}

/** Darmowy plan Groq liczy na minutę razem pytanie i miejsce na odpowiedź. */
const PER_MINUTE = 8000;
export async function learn<S extends z.ZodType>(system: string, user: string, shape: S, effort: "low" | "medium" = "low", room = 5500): Promise<z.output<S>> {
  client ??= new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1", timeout: 75_000, maxRetries: 0 });
  const { $schema: _, ...schema } = z.toJSONSchema(shape);
  try {
    const body = {
      model: process.env.LEARN_MODEL || "openai/gpt-oss-120b", stream: false as const, temperature: 0.4, reasoning_effort: effort, include_reasoning: false,
      max_completion_tokens: room,
      messages: [{ role: "system" as const, content: system }, { role: "user" as const, content: user }],
      response_format: { type: "json_schema" as const, json_schema: { name: "wynik", strict: true, schema } },
    };
    const { choices: [choice] } = await client.chat.completions.create(body);
    if (choice?.finish_reason === "length") throw new TooLong("urwana odpowiedź");
    try { return shape.parse(JSON.parse(choice?.message.content ?? "")); } catch { throw new TooLong("zepsuta odpowiedź"); }
  } catch (e) {
    if (e instanceof OpenAI.APIError && e.status === 413) {
      // Groq podaje, ile brakuje: „Limit 8000, Requested 8123”.
      const m = /Limit (\d+), Requested (\d+)/.exec(e.message), over = m ? Number(m[2]) - Number(m[1]) : room + 2500 - PER_MINUTE;
      const less = room - Math.max(over, 200) - 100;
      if (less >= 1200) return learn(system, user, shape, effort, less);
      throw new TooLong("za duże pytanie");
    }
    if (e instanceof OpenAI.BadRequestError && /json|schema/i.test(e.message)) throw new TooLong("zepsuta odpowiedź");
    // Awaria po stronie Groq nie jest winą kursu, więc tylko czekamy.
    if (e instanceof OpenAI.InternalServerError) throw new Busy(30_000);
    if (e instanceof OpenAI.RateLimitError) {
      const s = Number(e.headers?.get("retry-after"));
      throw new Busy(Math.min(3_600_000, (Number.isFinite(s) && s > 0 ? s : 30) * 1000 + 1000));
    }
    if (e instanceof OpenAI.AuthenticationError || e instanceof OpenAI.PermissionDeniedError || e instanceof OpenAI.NotFoundError) {
      console.error("Groq odrzuca klucz albo model:", e.status);
      throw new Broken("Groq");
    }
    throw e;
  }
}
