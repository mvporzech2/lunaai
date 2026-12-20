// Import eksportu z Flo (JSON lub TXT od pomocy Flo).
// Flo nie publikuje schematu pliku, dlatego szukamy par dat początku i końca okresu
// w całej strukturze zamiast polegać na jednym układzie pól.
import { addDays, diffDays, isDate } from "./cycle.ts";
import type { DayLog, LogGroup } from "./log.ts";

export type FloPreview = { periods: { start: string; end: string | null }[]; logs: DayLog[] };

const norm = (k: string) => k.toLowerCase().replace(/[^a-z]/g, "");
const START = new Set(["periodstartdate", "periodstart", "startdate", "start", "datestart", "menstruationstart", "cyclestartdate"]);
const END = new Set(["periodenddate", "periodend", "enddate", "end", "dateend", "menstruationend"]);
const RELEVANT = /period|cycle|menstru/i;
const SKIP = /predict|forecast|estimat|pregnan|subscription|fertil|ovulat/i;

function toDate(v: unknown): string | null {
  if (typeof v === "number" && v > 0 && v < 1e13) v = new Date(v > 1e11 ? v : v * 1000).toISOString();
  if (typeof v !== "string") return null;
  const iso = v.match(/^\s*(\d{4})[-/.](\d{2})[-/.](\d{2})/);
  const eu = v.match(/^\s*(\d{2})\.(\d{2})\.(\d{4})/);
  const d = iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : eu ? `${eu[3]}-${eu[2]}-${eu[1]}` : "";
  return isDate(d) ? d : null;
}

const TAGS: [RegExp, LogGroup, string][] = [
  [/cramp/, "symptoms", "cramps"], [/headache/, "symptoms", "headache"], [/backache/, "symptoms", "backache"],
  [/breast|tender/, "symptoms", "breasts"], [/bloat/, "symptoms", "bloating"], [/acne/, "symptoms", "acne"],
  [/nausea/, "symptoms", "nausea"], [/insomnia/, "symptoms", "insomnia"], [/craving/, "symptoms", "cravings"],
  [/spotting/, "flow", "spotting"], [/heavy/, "flow", "heavy"], [/medium/, "flow", "medium"], [/light/, "flow", "light"],
  [/swing/, "mood", "swings"], [/^happy/, "mood", "happy"], [/energetic/, "mood", "energetic"], [/anxi/, "mood", "anxious"],
  [/irritat|angry/, "mood", "irritated"], [/^sad/, "mood", "sad"], [/calm/, "mood", "calm"], [/fatigue|tired/, "mood", "tired"],
  [/eggwhite/, "discharge", "eggwhite"], [/creamy/, "discharge", "creamy"], [/sticky/, "discharge", "sticky"], [/watery/, "discharge", "watery"],
  [/unprotected/, "sex", "unprotected"], [/^protected/, "sex", "protected"],
];
const WORD_KEYS = new Set(["subcategory", "name", "value", "type", "symptom", "mood"]);

export function parseFlo(text: string, today: string, adult: boolean): FloPreview {
  const periods = new Map<string, string | null>();
  const logs = new Map<string, DayLog>();
  const addPeriod = (start: string | null, end: string | null) => {
    if (!start || start > today || start < addDays(today, -365 * 40)) return;
    const valid = end && end >= start && end <= today && diffDays(end, start) <= 14 ? end : null;
    if (valid || !periods.has(start)) periods.set(start, valid);
  };
  const addWord = (date: string, word: string, context: string) => {
    for (const [re, group, key] of TAGS) {
      if (!re.test(word) || (group === "sex" && !adult)) continue;
      // „light” czy „heavy” znaczą krwawienie tylko w odpowiedniej kategorii.
      if (group === "flow" && key !== "spotting" && !/flow|period|bleed|menstr/i.test(context)) continue;
      const log = logs.get(date) ?? { date, tags: {}, note: "", temperature: null, weight: null };
      log.tags[group] = group === "flow" || group === "discharge" ? [key] : [...new Set([...(log.tags[group] ?? []), key])];
      logs.set(date, log);
      return;
    }
  };

  const walk = (node: unknown, path: string, depth: number) => {
    if (depth > 40 || SKIP.test(path)) return;
    if (Array.isArray(node)) { for (const n of node) walk(n, path, depth + 1); return; }
    if (!node || typeof node !== "object") return;
    let start: string | null = null, end: string | null = null, date: string | null = null;
    let named = false, category = "";
    const words: string[] = [];
    for (const [k, v] of Object.entries(node)) {
      const n = norm(k);
      if (START.has(n)) { start ??= toDate(v); named ||= RELEVANT.test(k); }
      else if (END.has(n)) end ??= toDate(v);
      else if (n === "date" || n === "day") date = toDate(v);
      else if (n === "category" && typeof v === "string") category = v;
      else if (WORD_KEYS.has(n) && typeof v === "string") words.push(norm(v));
      if (v && typeof v === "object") walk(v, `${path}.${k}`, depth + 1);
    }
    if (start && (named || RELEVANT.test(path))) addPeriod(start, end);
    if (date && date <= today) for (const w of words) addWord(date, w, `${category} ${path} ${w}`);
  };

  let json: unknown;
  try { json = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { /* plik tekstowy */ }
  if (json !== undefined) walk(json, "", 0);
  else {
    let open: string | null = null;
    for (const line of text.split(/\r?\n/)) {
      if (SKIP.test(line) || !RELEVANT.test(line)) continue;
      const dates = [...line.matchAll(/\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}\.\d{2}\.\d{4}/g)].map((m) => toDate(m[0]));
      if (!dates.length) continue;
      if (dates.length >= 2) { addPeriod(dates[0], dates[1]); open = null; }
      else if (/start/i.test(line)) { open = dates[0]; addPeriod(open, null); }
      else if (/end/i.test(line) && open) { addPeriod(open, dates[0]); open = null; }
    }
  }

  // Zbyt bliskie początki to ten sam okres zapisany w kilku miejscach pliku.
  const merged: FloPreview["periods"] = [];
  for (const [start, end] of [...periods].sort(([a], [b]) => a.localeCompare(b))) {
    const prev = merged.at(-1);
    if (prev && diffDays(start, prev.start) <= 10) prev.end ??= end;
    else merged.push({ start, end });
  }
  return { periods: merged, logs: [...logs.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}
