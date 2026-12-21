// Luna-1.5 Learn: osobny model tylko do kursów (openai/gpt-oss-120b w Groq). Dostaje temat, poziom i notatki z formularza,
// nigdy imienia, notatek z Informacji ani rozmów.
import OpenAI from "openai";
import { z } from "zod";

let client: OpenAI | undefined;
export const learnReady = () => !!process.env.GROQ_API_KEY;
/** Limit Groq: wracamy do pracy po tylu milisekundach. */
export class Busy extends Error { wait: number; constructor(wait: number) { super("limit Groq"); this.wait = wait; } }
/** Błąd, którego ponawianie nie naprawi, np. zły klucz. */
export class Broken extends Error {}

export async function learn<S extends z.ZodType>(system: string, user: string, shape: S, effort: "low" | "medium" = "low"): Promise<z.output<S>> {
  client ??= new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1", timeout: 75_000, maxRetries: 0 });
  const { $schema: _, ...schema } = z.toJSONSchema(shape);
  try {
    const body = {
      model: process.env.LEARN_MODEL || "openai/gpt-oss-120b", stream: false as const, temperature: 0.4, reasoning_effort: effort, include_reasoning: false,
      // Darmowy plan Groq ma mały limit tokenów na minutę, więc odpowiedź też musi się w nim zmieścić.
      max_completion_tokens: 5500,
      messages: [{ role: "system" as const, content: system }, { role: "user" as const, content: user }],
      response_format: { type: "json_schema" as const, json_schema: { name: "wynik", strict: true, schema } },
    };
    const { choices: [choice] } = await client.chat.completions.create(body);
    return shape.parse(JSON.parse(choice?.message.content ?? ""));
  } catch (e) {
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
