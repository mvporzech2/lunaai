// Przygotowanie odpowiedzi do czytania na głos.
import { readable } from "./blocks.ts";

export const forEars = (text: string) => readable(text).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_#`>•]/g, "").replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/\s+/g, " ").trim();
/** Długie zdania dzielimy na przecinkach, bo przeglądarki urywają długie wypowiedzi. */
export function bites(sentence: string, max = 180): string[] {
  const out: string[] = [];
  let now = "";
  for (const part of sentence.split(/(?<=[,;:])\s+|(?<=\s)(?=[–-]\s)/)) for (const bit of part.length > max ? part.match(new RegExp(`.{1,${max}}(?:\\s|$)|.{1,${max}}`, "g"))! : [part]) {
    if (!bit.trim()) continue;
    if (now && now.length + bit.length + 1 > max) { out.push(now); now = ""; }
    now = now ? `${now} ${bit.trim()}` : bit.trim();
  }
  if (now) out.push(now);
  return out;
}
/** Zdania gotowe do powiedzenia i miejsce, w którym skończyły się pełne zdania. final: reszta tekstu też jest gotowa. */
export function sentences(text: string, from: number, final: boolean): { ready: string[]; to: number } {
  const ready: string[] = [], end = /(?:[.!?…]+["”)*]*|\n)(?=\s)\s*/g;
  let at = from;
  end.lastIndex = from;
  for (let m = end.exec(text); m; m = end.exec(text)) {
    // „np.”, „14.” i podobne kropki nie kończą zdania.
    if (m[0].startsWith(".") && /(?:^|\s)(?:np|itd|itp|m\.in|tzw|ok|ul|dr|prof|\d{1,2})$/i.test(text.slice(at, m.index))) continue;
    const s = forEars(text.slice(at, m.index + m[0].length));
    if (s) ready.push(s);
    at = m.index + m[0].length;
  }
  if (final) { const s = forEars(text.slice(at)); if (s) ready.push(s); at = text.length; }
  return { ready, to: at };
}
/** Który z głosów urządzenia brzmi najlepiej po polsku. */
export function bestVoice<V extends { lang: string; name: string }>(voices: V[]): V | null {
  const score = (v: V) => (/natural|online|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (/zofia|zosia|ewa|agnieszka|paulina|google/i.test(v.name) ? 2 : 0);
  return voices.filter((v) => /^pl\b/i.test(v.lang.replace("_", "-"))).sort((a, b) => score(b) - score(a))[0] ?? null;
}
