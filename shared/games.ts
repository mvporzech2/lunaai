// Minigry na przerwę: słowa i zasady, które da się sprawdzić testem.
import { shuffle } from "./learn.ts";

/** Zwykłe polskie rzeczowniki, zawsze po pięć liter. */
export const WORDS = `morze plaża zamek kubek lampa szafa krowa burza wiatr kwiat trawa rower balon piłka miska fotel dywan sufit klucz drzwi ogród rzeka wyspa rybka żabka panda koala zebra osioł kogut radio teatr obraz farba pióro nauka praca sport basen narty sanki śnieg droga ulica domek chleb masło mleko jajko banan arbuz melon dynia burak wafel kakao sokół orzeł gołąb motyl ważka niebo świat grzyb perła koral lalka robot ekran wazon kocyk bluza torba zegar mydło humor hobby album bilet scena aktor poeta bajka magia tęcza`.split(" ");
export const TRIES = 6;
export type Mark = "ok" | "near" | "miss";
/** ok: litera na miejscu, near: jest w słowie gdzie indziej. Powtórzona litera liczy się tylko tyle razy, ile jest w słowie. */
export function mark(guess: string, word: string): Mark[] {
  const g = [...guess], w = [...word], left = w.filter((c, i) => c !== g[i]);
  return g.map((c, i) => { if (c === w[i]) return "ok"; const at = left.indexOf(c); if (at < 0) return "miss"; left.splice(at, 1); return "near"; });
}
/** Najlepsza znana wskazówka dla każdej litery, do kolorów klawiatury. */
export function known(guesses: string[], word: string): Record<string, Mark> {
  const out: Record<string, Mark> = {}, rank = { miss: 0, near: 1, ok: 2 };
  for (const g of guesses) mark(g, word).forEach((m, i) => { const c = [...g][i]; if (!out[c] || rank[m] > rank[out[c]]) out[c] = m; });
  return out;
}
/** Losuje słowo, którego nie było w ostatnich grach. */
export const drawWord = (recent: string[], random = Math.random) => shuffle(WORDS.filter((w) => !recent.includes(w)), random)[0] ?? WORDS[0];
export const dealPairs = (kinds: number, random = Math.random) => shuffle(Array.from({ length: kinds * 2 }, (_, i) => i % kinds), random);
