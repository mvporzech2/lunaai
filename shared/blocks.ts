// Bloki interaktywne w odpowiedziach Luny. Model zapisuje je zwykłym tekstem między ```, więc zepsuty blok
// da się zawsze pokazać jako tekst i nic nie ginie.

export const BLOCKS = { lista: "listę", quiz: "quiz", wykres: "wykres", porownanie: "porównanie", kroki: "kroki" } as const;
export type BlockKind = keyof typeof BLOCKS;
export type Question = { q: string; options: string[]; answer: number; why: string };
export type Block =
  | { kind: "lista"; title: string; items: string[] }
  | { kind: "quiz"; questions: Question[] }
  | { kind: "wykres"; title: string; unit: string; bars: { label: string; value: number }[] }
  | { kind: "porownanie"; title: string; columns: string[]; rows: { label: string; cells: string[] }[] }
  | { kind: "kroki"; title: string; steps: { title: string; text: string }[] };
/** n: który to blok w wiadomości. Pod tym numerem zapisujemy odhaczone punkty i wybrane odpowiedzi. */
export type Piece = { text: string } | { block: Block; n: number } | { making: BlockKind };

const clean = (s: string) => s.replace(/\*\*|__|`/g, "").trim();
const kindOf = (name: string) => name.toLowerCase().replace("ó", "o") as BlockKind;

export function parseBlock(kind: BlockKind, body: string): Block | null {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const title = lines[0] && !/^([-+=?#|•*]|\d+[.)])/.test(lines[0]) && !(kind === "wykres" && /:\s*-?[\d.,]+\s*$/.test(lines[0])) ? lines.shift()! : "";
  const point = (l: string) => clean(l.replace(/^([-•*+]|\d+[.)])\s*(\[[ xX]?\]\s*)?/, ""));
  if (kind === "lista") {
    const items = lines.map(point).filter(Boolean).slice(0, 20);
    return items.length ? { kind, title: clean(title), items } : null;
  }
  if (kind === "quiz") {
    const questions: Question[] = [];
    let now: Question | null = title ? { q: clean(title), options: [], answer: -1, why: "" } : null;
    const close = () => { if (now && now.options.length >= 2 && now.options.length <= 6 && now.answer >= 0) questions.push(now); now = null; };
    for (const l of lines) {
      const rest = clean(l.slice(1));
      if (l[0] === "?") { close(); now = { q: rest, options: [], answer: -1, why: "" }; }
      else if (now && (l[0] === "-" || l[0] === "+")) { if (l[0] === "+") { if (now.answer >= 0) { now = null; continue; } now.answer = now.options.length; } now.options.push(rest); }
      else if (now && l[0] === "=") now.why = rest;
    }
    close();
    return questions.length ? { kind, questions: questions.slice(0, 5) } : null;
  }
  if (kind === "wykres") {
    const [name, unit = ""] = title.split("|").map(clean);
    const bars = lines.flatMap((l) => { const m = /^(?:[-•*]\s*)?(.+?):\s*(\d+(?:[.,]\d+)?)\s*\D{0,12}$/.exec(l); return m ? [{ label: clean(m[1]), value: Number(m[2].replace(",", ".")) }] : []; });
    return bars.length >= 2 && bars.length <= 12 && bars.length === lines.length && bars.some((b) => b.value > 0) ? { kind, title: name, unit, bars } : null;
  }
  if (kind === "porownanie") {
    const table = lines.filter((l) => l.includes("|") && !/^[|\s:-]+$/.test(l)).map((l) => l.replace(/^\||\|$/g, "").split("|").map(clean));
    const [head, ...rows] = table, columns = head?.slice(1) ?? [];
    return columns.length >= 2 && columns.length <= 4 && rows.length && rows.every((r) => r.length === head.length) ? { kind, title: clean(title), columns, rows: rows.slice(0, 10).map(([label, ...cells]) => ({ label, cells })) } : null;
  }
  const steps: { title: string; text: string }[] = [];
  for (const l of lines) {
    if (l[0] === "#") steps.push({ title: clean(l.replace(/^#+\s*/, "")), text: "" });
    else if (steps.length) { const s = steps.at(-1)!; s.text += (s.text ? "\n" : "") + clean(l); }
  }
  return steps.length >= 2 && steps.every((s) => s.title) ? { kind: "kroki", title: clean(title), steps: steps.slice(0, 12) } : null;
}

const NAMES = "lista|quiz|wykres|por[oó]wnanie|kroki";
const FENCE = new RegExp("```[ \\t]*(" + NAMES + ")[ \\t]*\\n([\\s\\S]*?)(?:\\n[ \\t]*```|```)", "gi");
const OPEN = new RegExp("```[ \\t]*(" + NAMES + ")?[ \\t]*(?:\\n([\\s\\S]*))?$", "i");
/** live: odpowiedź jeszcze płynie, więc niedomknięty blok dopiero powstaje. */
export function pieces(content: string, live = false): Piece[] {
  const out: Piece[] = [];
  const text = (s: string) => { if (s.trim()) out.push({ text: s.trim() }); };
  let from = 0, n = 0;
  const add = (kind: BlockKind, body: string) => { const block = parseBlock(kind, body); if (block) out.push({ block, n }); else text(plainLines(body)); n++; };
  for (const m of content.matchAll(FENCE)) { text(content.slice(from, m.index)); add(kindOf(m[1]), m[2]); from = m.index + m[0].length; }
  const rest = content.slice(from), open = OPEN.exec(rest);
  if (open?.[1] && rest.slice(0, open.index).split("```").length % 2) {
    text(rest.slice(0, open.index));
    if (live) out.push({ making: kindOf(open[1]) }); else add(kindOf(open[1]), open[2] ?? "");
  } else text(rest);
  return out;
}
/** Znaki sterujące bloku zamienione na zwykłe punkty. */
const plainLines = (body: string) => body.split("\n").map((l) => l.trim()).filter((l) => l && !/^[|\s:-]+$/.test(l)).map((l) => l.replace(/^[?#]+\s*/, "").replace(/^\+\s*/, "- ").replace(/^=\s*/, "")).join("\n");
/** Cała odpowiedź jako zwykły tekst: do kopiowania, wyszukiwarki i czytania na głos. */
export function readable(content: string): string {
  return pieces(content).map((p) => {
    if ("text" in p) return p.text;
    if ("making" in p) return "";
    const b = p.block, title = "title" in b && b.title ? `${b.title}\n` : "";
    if (b.kind === "lista") return title + b.items.map((i) => `• ${i}`).join("\n");
    if (b.kind === "quiz") return b.questions.map((q) => `${q.q}\n${q.options.map((o) => `• ${o}`).join("\n")}`).join("\n\n");
    if (b.kind === "wykres") return title + b.bars.map((x) => `${x.label}: ${String(x.value).replace(".", ",")}${b.unit ? ` ${b.unit}` : ""}`).join("\n");
    if (b.kind === "porownanie") return title + b.rows.map((r) => `${r.label}: ${r.cells.map((c, i) => `${b.columns[i]}: ${c}`).join("; ")}`).join("\n");
    return title + b.steps.map((s) => `${s.title}\n${s.text}`).join("\n\n");
  }).filter(Boolean).join("\n\n").replaceAll("**", "");
}
