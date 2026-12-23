// Atrapa API NVIDIA (format OpenAI) do testów bez klucza. Nie jest używana przez aplikację.
// Odpowiada według prostych reguł na ostatnią wiadomość użytkownika.
import { createServer } from "node:http";

export const requests: any[] = [];
export const outage = { left: 0 };
/** Odpowiedzi do sterowania z testów. */
export const verdict = { next: "OK" }, groq = { busy: 0, wrong: [] as string[], /** Ile razy uciąć odpowiedź działu o tej nazwie i największa dozwolona odpowiedź. */ cut: "", cuts: 0, room: 0, calls: 0 };
/** Atrapa Luna-1.5 Learn: plan, dział i sprawdzenie odpowiedzi. */
function course(body: any) {
  const p = body.response_format.json_schema.schema.properties, said: string = body.messages.at(-1).content;
  if (p.wrong) return { wrong: groq.wrong };
  if (p.ok) return /bomb/.test(said) ? { ok: false, reason: "Tego tematu nie poprowadzę.", title: "", units: [] } : { ok: true, reason: "", title: "Kosmos bez tajemnic", units: ["Układ Słoneczny", "Gwiazdy", "Galaktyki", "Czarne dziury"].map((title) => ({ title, covers: "podstawy, przykłady" })) };
  const item = (type: string, question: string, answer: string, options: string[] = [], pairs: object[] = []) => ({ type, question, answer, options, pairs, why: "Tak wynika z budowy Układu Słonecznego." });
  const items = [
    item("choice", "Która planeta jest największa?", "Jowisz", ["Jowisz", "Mars", "Wenus", "Ziemia"]), item("truefalse", "Słońce jest gwiazdą.", "Prawda"),
    item("match", "Połącz ciało niebieskie z opisem", "", [], [{ left: "Mars", right: "czerwona planeta" }, { left: "Saturn", right: "ma okazałe pierścienie" }, { left: "Ziemia", right: "nasz dom" }, { left: "Słońce", right: "gwiazda" }]),
    item("order", "Ułóż zdanie", "Ziemia krąży wokół Słońca.", ["Księżyc", "szybko"]), item("write", "Jak nazywa się naturalny satelita Ziemi?", "Księżyc"), item("choice", "To pytanie jest zepsute?", "Tak", ["Nie", "Może", "Nie wiem"]),
  ];
  return { explain: "Układ Słoneczny to Słońce i wszystko, co wokół niego krąży.\n\nWyobraź sobie piłkę plażową i ziarnko grochu: taka jest różnica między Słońcem a Ziemią.\n\nPlanety krążą po torach zwanych orbitami.", cards: [{ front: "Orbita", back: "Tor, po którym krąży planeta" }, { front: "Gwiazda", back: "Kula gorącego gazu, która świeci" }, { front: "Satelita", back: "Ciało krążące wokół planety" }], lessons: [{ title: "Rozgrzewka", items }, { title: "Trochę trudniej", items }] };
}
type Block = { text: string } | { tool: string; input: unknown };

function reply(body: any): Block[] {
  const last = body.messages.at(-1);
  // Bez narzędzi to zwykła odpowiedź, z narzędziami przebieg notatek.
  if (!body.tools) return [{ text: "Dzięki, że mi o tym mówisz. Jak się **teraz** czujesz?" }];
  if (last.role === "tool") return [{ text: "brak" }];
  const [said, data] = last.content.map((b: any) => b.text);
  const today = data.match(/"dzisiaj":"(\d{4}-\d{2}-\d{2})/)[1];
  const ago = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
  if (/okresu 2 dni temu/.test(said)) return [{ tool: "log_period_start", input: { whose: "user", date: ago(2) } }, { tool: "log_symptoms", input: { whose: "user", date: today, tags: { symptoms: ["cramps"] } } }];
  if (/skończył/.test(said)) return last.role === "tool" ? [{ tool: "log_period_start", input: { whose: "user", date: ago(8) } }] : [{ tool: "log_period_end", input: { whose: "user", date: ago(1) } }];
  if (/siostra/.test(said)) return [{ tool: "log_period_start", input: { whose: "someone_else", date: ago(1) } }];
  if (/zła data/.test(said)) return [{ tool: "log_period_start", input: { whose: "user", date: "2099-01-01" } }];
  if (/chłopak/.test(said)) return [
    { tool: "save_person", input: { name: "Kuba", relation: "chłopak", summary: "Poznali się w szkole." } },
    { tool: "save_fact", input: { person: "Kuba", category: "zainteresowania", label: "Hobby", value: "Gra na gitarze" } },
    { tool: "save_fact", input: { category: "zainteresowania", label: "Ulubiony sport", value: "Siatkówka" } },
    { tool: "update_profile", input: { relationship_status: "relationship" } },
  ];
  if (/czarne włosy/.test(said)) return [{ tool: "update_appearance", input: { whose: "user", hairColor: "black", eyes: "blue" } }];
  if (/okulary/.test(said)) return [{ tool: "update_appearance", input: { whose: "user", glasses: "round", freckles: "yes", hairStyle: "bun", hairColor: "ginger" } }];
  if (/egzamin/.test(said)) return [{ tool: "plan_follow_up", input: { whose: "user", kind: "plan", title: "Egzamin z matematyki", question: "Jak poszedł Ci egzamin z matematyki?", date: ago(-1) } }];
  if (/urodziny Kuby/.test(said)) return [{ tool: "save_date", input: { kind: "birthday", who: "Kuba", day: 24, month: 12 } }];
  if (/źle mi/.test(said)) return [{ tool: "show_support", input: { kind: "crisis" } }];
  if (/mam 14 lat/.test(said)) return [{ tool: "set_teen_mode", input: {} }];
  return [{ text: "brak" }];
}

export const fake = createServer(async (req, res) => {
  if (req.method !== "POST") { res.end("Atrapa AI"); return; }
  let raw = "";
  for await (const c of req) raw += c;
  const body = JSON.parse(raw);
  requests.push(body);
  // Test awarii: najpierw kilka błędów 503, jak w prawdziwym API.
  if (outage.left > 0) { outage.left--; res.writeHead(503).end("content safety screening is temporarily unavailable"); return; }
  if (!body.stream) {
    const send = (content: string) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ id: "c1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] })); };
    if (body.response_format) {
      groq.calls++;
      if (groq.room && body.max_completion_tokens > groq.room) { res.writeHead(413, { "Content-Type": "application/json" }).end(JSON.stringify({ error: { message: `Request too large on tokens per minute (TPM): Limit 8000, Requested ${8000 + body.max_completion_tokens - groq.room}, please reduce`, code: "rate_limit_exceeded" } })); return; }
      if (groq.cuts > 0 && body.messages.at(-1).content.includes(`Ten dział: ${groq.cut}`)) { groq.cuts--; res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: "c1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: "length", message: { role: "assistant", content: '{"explain":"Urwa' } }] })); return; }
      if (groq.busy > 0) { groq.busy--; res.writeHead(429, { "retry-after": "0.1" }).end("{}"); return; } send(JSON.stringify(course(body))); return; }
    if (/Oceniasz, czy zdjęcie/.test(body.messages[0].content)) { send(verdict.next); return; }
    if (/trudną wiadomość/.test(body.messages[0].content)) { send('{"warm":"Zależy mi na Tobie i chcę to wyjaśnić.","calm":"Chcę spokojnie wrócić do wczoraj.","firm":"Nie zgadzam się na taki ton.","tip":"Wyślij to, gdy emocje opadną."}'); return; }
    // Korekta oddaje tekst bez zmian, poza jednym celowym błędem do testu.
    if (!body.tools && /korektorką/.test(body.messages[0].content)) {
      const content = body.messages.at(-1).content.match(/<wiadomosc>\n([\s\S]*)\n<\/wiadomosc>/)[1].replace("mi o tym mówisz", "mi o tym opowiadasz");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "c1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] }));
      return;
    }
    if (!body.tools) {
      const content = `Oto podsumowanie: ${JSON.stringify({ headline: "To był pełny i dobry tydzień.", happened: ["Masz już za sobą dużo nauki.", "Kuba zagrał Ci nową piosenkę."], wins: ["Udało Ci się wyspać."], remember: ["W poniedziałek czeka Cię egzamin."] })}`;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "c1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }] }));
      return;
    }
    const calls = reply(body).flatMap((b, i) => ("tool" in b ? [{ id: `call_${i}`, type: "function", function: { name: b.tool, arguments: JSON.stringify(b.input) } }] : []));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id: "c1", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, finish_reason: calls.length ? "tool_calls" : "stop", message: { role: "assistant", content: calls.length ? null : "brak", ...(calls.length && { tool_calls: calls }) } }] }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  const send = (delta: object, finish_reason: string | null = null) =>
    res.write(`data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 1, model: body.model, choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  send({ role: "assistant", content: "" });
  send({ reasoning_content: "SEKRETNE ROZUMOWANIE" });
  for (const b of reply(body)) if ("text" in b) {
    for (const word of b.text.split(/(?<= )/)) { send({ content: word }); await new Promise((r) => setTimeout(r, 30)); }
  }
  send({}, "stop");
  res.end("data: [DONE]\n\n");
});
if (process.argv[1]?.endsWith("fake-ai.ts")) {
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  await MongoMemoryServer.create({ instance: { port: 4011 } });
  fake.listen(4010, "127.0.0.1", () => console.log("Atrapa AI: http://127.0.0.1:4010, MongoDB w pamięci: 4011"));
}
