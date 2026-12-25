// Garderoba: rzeczy dla Pluski i dodatkowe ubrania postaci 3D. Odblokowują je nauka, cele i pory roku. Wspólne dla serwera i przeglądarki.
export const SEASONS = { zima: "zimą", wiosna: "wiosną", lato: "latem", jesien: "jesienią" } as const;
export type Season = keyof typeof SEASONS;
export const seasonOf = (date: string): Season => (["zima", "zima", "wiosna", "wiosna", "wiosna", "lato", "lato", "lato", "jesien", "jesien", "jesien", "zima"] as const)[Number(date.slice(5, 7)) - 1];

/** drops: krople z lekcji, goals: odhaczone dni celów, letters: napisane listy, team: kurs ze znajomymi. */
export type Progress = { drops: number; goals: number; letters: number; team: number };
export type Need = Partial<Progress> & { season?: Season };
type Item = { label: string; need?: Need };
const define = <T extends Record<string, { label: string; items: Record<string, Item> }>>(t: T) => t;

export const WEAR = define({
  color: { label: "Kolor", items: {
    rozowa: { label: "Różowa" }, mietowa: { label: "Miętowa", need: { drops: 40 } }, blekitna: { label: "Błękitna", need: { goals: 5 } }, lawendowa: { label: "Lawendowa", need: { drops: 120 } },
    biala: { label: "Śnieżna", need: { goals: 15 } }, zlota: { label: "Złota", need: { drops: 300 } }, nocna: { label: "Nocna", need: { drops: 600 } },
  } },
  hat: { label: "Na głowę", items: {
    brak: { label: "Nic" }, kokarda: { label: "Kokarda", need: { drops: 25 } }, urodzinowa: { label: "Czapeczka z pomponem", need: { letters: 1 } }, beret: { label: "Beret", need: { goals: 3 } }, czarodziej: { label: "Kapelusz czarodzieja", need: { drops: 200 } },
    biret: { label: "Biret", need: { drops: 350 } }, korona: { label: "Korona", need: { drops: 500 } }, kosmos: { label: "Hełm kosmiczny", need: { goals: 30 } },
    zimowa: { label: "Zimowa czapka", need: { season: "zima" } }, wianek: { label: "Wianek", need: { season: "wiosna" } }, slomkowy: { label: "Słomkowy kapelusz", need: { season: "lato" } }, liscie: { label: "Korona z liści", need: { season: "jesien" } },
  } },
  face: { label: "Okulary", items: {
    brak: { label: "Nic" }, okragle: { label: "Okrągłe" }, sloneczne: { label: "Słoneczne", need: { drops: 80 } }, serca: { label: "Serduszka", need: { drops: 160 } }, monokl: { label: "Monokl", need: { goals: 10 } },
  } },
  neck: { label: "Na szyję", items: {
    brak: { label: "Nic" }, muszka: { label: "Muszka", need: { drops: 60 } }, szalik: { label: "Szalik", need: { goals: 2 } }, muszle: { label: "Naszyjnik z muszli", need: { goals: 7 } }, medal: { label: "Medal drużyny", need: { team: 1 } }, peleryna: { label: "Peleryna", need: { goals: 20 } },
  } },
});
export type Slot = keyof typeof WEAR;
export type FullWear = { [S in Slot]: keyof (typeof WEAR)[S]["items"] & string };
export type Wear = Partial<FullWear>;
export const SLOTS = Object.keys(WEAR) as Slot[];
export const NAKED: FullWear = { color: "rozowa", hat: "brak", face: "brak", neck: "brak" };
export const itemsOf = (slot: Slot) => Object.entries(WEAR[slot].items as Record<string, Item>);
export const needOf = (slot: Slot, id: string): Need | undefined => (WEAR[slot].items as Record<string, Item>)[id]?.need;

/** Ubrania postaci 3D, które trzeba odblokować. Pozostałe są dostępne od razu. */
export const OUTFITS = {
  stripes: { drops: 50 }, checks: { goals: 4 }, sweater: { season: "zima" }, stars: { goals: 12 }, wave: { drops: 150 }, varsity: { drops: 400 },
} as const satisfies Record<string, Need>;
export const outfitNeed = (id: string): Need | undefined => (Object.hasOwn(OUTFITS, id) ? OUTFITS[id as keyof typeof OUTFITS] : undefined);

export const isOpen = (need: Need | undefined, p: Progress, season: Season) =>
  !need || ((!need.season || need.season === season) && (["drops", "goals", "letters", "team"] as const).every((k) => p[k] >= (need[k] ?? 0)));
const days = (n: number) => (n === 1 ? "1 dzień" : `${n} dni`);
/** Co jeszcze trzeba zrobić, np. „Jeszcze 20 kropli z lekcji”. */
export function needText(need: Need, p: Progress): string {
  if (need.season) return `Wraca ${SEASONS[need.season]}`;
  if (need.drops) return `Jeszcze ${need.drops - p.drops} ${dropsWord(need.drops - p.drops)}`;
  if (need.goals) return `Jeszcze ${days(need.goals - p.goals)} z celem`;
  return need.letters ? "Napisz list do siebie" : "Zrób kurs ze znajomymi";
}
export function dropsWord(n: number) { const d = n % 10, h = n % 100; return n === 1 ? "kropla" : d >= 2 && d <= 4 && (h < 12 || h > 14) ? "krople" : "kropli"; }

/** Zostawia tylko znane rzeczy, które ta osoba może teraz nosić. */
export function cleanWear(input: unknown, p: Progress, season: Season): Wear {
  const out: Record<string, string> = {};
  for (const slot of SLOTS) {
    const id = (input as Record<string, unknown> | null)?.[slot];
    if (typeof id === "string" && Object.hasOwn(WEAR[slot].items, id) && isOpen(needOf(slot, id), p, season)) out[slot] = id;
  }
  return out as Wear;
}
/** Rzeczy sezonowe same schodzą, gdy kończy się ich pora. */
export const wearNow = (w: Wear, season: Season): FullWear => {
  const out = { ...NAKED, ...w } as Record<Slot, string>;
  for (const slot of SLOTS) { const s = needOf(slot, out[slot])?.season; if (s && s !== season) out[slot] = NAKED[slot]; }
  return out as FullWear;
};
