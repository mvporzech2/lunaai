// Aksolotl i jego szafa: odmiana, wzór, skrzela, oczy, dodatki i tło. Dodatki odblokowują nauka, cele, więź i pory roku. Wspólne dla serwera i przeglądarki.
export const SEASONS = { zima: "zimą", wiosna: "wiosną", lato: "latem", jesien: "jesienią" } as const;
export type Season = keyof typeof SEASONS;
export const seasonOf = (date: string): Season => (["zima", "zima", "wiosna", "wiosna", "wiosna", "lato", "lato", "lato", "jesien", "jesien", "jesien", "zima"] as const)[Number(date.slice(5, 7)) - 1];

/** drops: krople z lekcji, goals: odhaczone dni celów, letters: napisane listy, team: kurs ze znajomymi, bond: serduszka od aksolotla. */
export type Progress = { drops: number; goals: number; letters: number; team: number; bond: number };
const COUNTS = ["drops", "goals", "letters", "team", "bond"] as const;
export type Need = Partial<Progress> & { season?: Season };
type Item = { label: string; need?: Need };
const define = <T extends Record<string, { label: string; items: Record<string, Item> }>>(t: T) => t;

export const WEAR = define({
  color: { label: "Aksolotl", items: {
    rozowa: { label: "Pluska" }, mietowa: { label: "Miętka" }, blekitna: { label: "Falka" }, lawendowa: { label: "Lawenda" }, biala: { label: "Śnieżka" },
    zlota: { label: "Miodek" }, nocna: { label: "Nocka" }, malinowa: { label: "Malinka" }, arbuzowa: { label: "Arbuzik" }, kakaowa: { label: "Kakao" },
    koralowa: { label: "Koral" }, panda: { label: "Panda" }, teczowa: { label: "Tęcza" }, kosmiczna: { label: "Kosmo" }, ognista: { label: "Iskra" },
  } },
  pattern: { label: "Wzór", items: {
    wlasny: { label: "Własny" }, gladki: { label: "Gładki" }, kropki: { label: "Kropki" }, paski: { label: "Paski" }, serduszka: { label: "Serduszka" }, gwiazdki: { label: "Gwiazdki" },
    platki: { label: "Płatki śniegu" }, fale: { label: "Fale" }, latki: { label: "Łatki" }, plomienie: { label: "Płomienie" }, tecza: { label: "Tęcza" }, galaktyka: { label: "Galaktyka" }, pestki: { label: "Arbuz" },
  } },
  gills: { label: "Skrzela", items: {
    wlasne: { label: "Własne" }, klasyczne: { label: "Klasyczne" }, puszyste: { label: "Puszyste" }, listki: { label: "Listki" }, piorka: { label: "Piórka" }, korale: { label: "Koralowce" },
    plomyki: { label: "Płomyki" }, serca: { label: "Serduszka" }, gwiazdy: { label: "Gwiazdki" }, falbanki: { label: "Falbanki" },
  } },
  eyes: { label: "Oczy", items: {
    wlasne: { label: "Własne" }, ciemne: { label: "Ciemne" }, niebieskie: { label: "Niebieskie" }, zielone: { label: "Zielone" }, bursztynowe: { label: "Bursztynowe" }, fioletowe: { label: "Fioletowe" }, rozowe: { label: "Różowe" }, dwa: { label: "Każde inne" },
  } },
  hat: { label: "Na głowę", items: {
    brak: { label: "Nic" }, kwiatek: { label: "Kwiatek" }, uszka: { label: "Królicze uszy" }, czapka: { label: "Czapka z daszkiem" }, kokarda: { label: "Kokarda", need: { drops: 25 } }, urodzinowa: { label: "Czapeczka z pomponem", need: { letters: 1 } }, beret: { label: "Beret", need: { goals: 3 } },
    zabka: { label: "Czapka żabka", need: { bond: 15 } }, grzyb: { label: "Muchomorek", need: { bond: 40 } }, kucharz: { label: "Czapka kucharza", need: { drops: 90 } }, pirat: { label: "Kapelusz pirata", need: { goals: 12 } }, czarodziej: { label: "Kapelusz czarodzieja", need: { drops: 200 } },
    biret: { label: "Biret", need: { drops: 350 } }, korona: { label: "Korona", need: { drops: 500 } }, aureola: { label: "Aureola", need: { bond: 120 } }, kosmos: { label: "Hełm kosmiczny", need: { goals: 30 } },
    zimowa: { label: "Zimowa czapka", need: { season: "zima" } }, wianek: { label: "Wianek", need: { season: "wiosna" } }, slomkowy: { label: "Słomkowy kapelusz", need: { season: "lato" } }, liscie: { label: "Korona z liści", need: { season: "jesien" } },
  } },
  face: { label: "Na buzię", items: {
    brak: { label: "Nic" }, okragle: { label: "Okrągłe okulary" }, piegi: { label: "Piegi" }, rumience: { label: "Rumieńce" }, sloneczne: { label: "Okulary słoneczne", need: { drops: 80 } }, serca: { label: "Okulary serduszka", need: { drops: 160 } }, monokl: { label: "Monokl", need: { goals: 10 } },
    wasy: { label: "Wąsy", need: { bond: 25 } }, gwiazdy: { label: "Okulary gwiazdki", need: { drops: 260 } }, maska: { label: "Maska bohatera", need: { goals: 18 } }, gogle: { label: "Gogle nurka", need: { bond: 70 } },
  } },
  neck: { label: "Na szyję", items: {
    brak: { label: "Nic" }, bandana: { label: "Bandanka" }, dzwonek: { label: "Dzwoneczek" }, muszka: { label: "Muszka", need: { drops: 60 } }, szalik: { label: "Szalik", need: { goals: 2 } }, muszle: { label: "Naszyjnik z muszli", need: { goals: 7 } }, medal: { label: "Medal drużyny", need: { team: 1 } },
    krawat: { label: "Krawat", need: { drops: 140 } }, serduszko: { label: "Wisiorek z sercem", need: { bond: 30 } }, kwiaty: { label: "Girlanda z kwiatów", need: { bond: 90 } }, peleryna: { label: "Peleryna", need: { goals: 20 } }, skrzydla: { label: "Skrzydełka", need: { bond: 150 } },
  } },
  hand: { label: "W łapce", items: {
    brak: { label: "Nic" }, kwiat: { label: "Tulipan" }, lizak: { label: "Lizak" }, latawiec: { label: "Balonik serce" }, lody: { label: "Lody", need: { bond: 10 } }, wiatrak: { label: "Wiatraczek", need: { drops: 50 } }, rozdzka: { label: "Magiczna różdżka", need: { drops: 180 } },
    lampion: { label: "Lampion", need: { goals: 6 } }, mis: { label: "Miś", need: { bond: 50 } }, parasolka: { label: "Parasolka", need: { goals: 15 } }, trojzab: { label: "Trójząb", need: { drops: 420 } }, mikrofon: { label: "Mikrofon", need: { bond: 100 } },
  } },
  scene: { label: "Tło", items: {
    laguna: { label: "Laguna" }, laka: { label: "Łąka" }, zachod: { label: "Zachód słońca" }, rafa: { label: "Rafa koralowa", need: { bond: 20 } }, pokoj: { label: "Przytulny pokój", need: { letters: 1 } }, las: { label: "Las grzybów", need: { goals: 5 } },
    slodycze: { label: "Kraina słodyczy", need: { drops: 110 } }, zorza: { label: "Zorza polarna", need: { drops: 240 } }, kosmos: { label: "Kosmos", need: { goals: 25 } }, zamek: { label: "Zamek w chmurach", need: { bond: 110 } },
  } },
});
export type Slot = keyof typeof WEAR;
export type FullWear = { [S in Slot]: keyof (typeof WEAR)[S]["items"] & string };
export type Wear = Partial<FullWear>;
export const SLOTS = Object.keys(WEAR) as Slot[];
/** Wygląd wybiera się w Informacjach, a dodatki w Garderobie. */
export const BODY_SLOTS = ["pattern", "gills", "eyes"] as const satisfies Slot[];
export const EXTRA_SLOTS = ["hat", "face", "neck", "hand", "scene"] as const satisfies Slot[];
export const NAKED: FullWear = { color: "rozowa", pattern: "wlasny", gills: "wlasne", eyes: "wlasne", hat: "brak", face: "brak", neck: "brak", hand: "brak", scene: "laguna" };
export type Kind = FullWear["color"];
export const KINDS = Object.keys(WEAR.color.items) as Kind[];
/** Własne cechy każdej odmiany i kilka słów o niej. */
export const BREEDS: Record<Kind, { text: string; pattern: Exclude<FullWear["pattern"], "wlasny">; gills: Exclude<FullWear["gills"], "wlasne">; eyes: Exclude<FullWear["eyes"], "wlasne"> }> = {
  rozowa: { text: "Różowa klasyka", pattern: "gladki", gills: "klasyczne", eyes: "ciemne" },
  mietowa: { text: "Mięta z listkami", pattern: "kropki", gills: "listki", eyes: "zielone" },
  blekitna: { text: "Prosto z morza", pattern: "fale", gills: "falbanki", eyes: "niebieskie" },
  lawendowa: { text: "Pachnie latem", pattern: "kropki", gills: "puszyste", eyes: "fioletowe" },
  biala: { text: "Biel i płatki śniegu", pattern: "platki", gills: "puszyste", eyes: "niebieskie" },
  zlota: { text: "Pasiasty jak pszczoła", pattern: "paski", gills: "klasyczne", eyes: "bursztynowe" },
  nocna: { text: "Świeci w ciemności", pattern: "gwiazdki", gills: "gwiazdy", eyes: "fioletowe" },
  malinowa: { text: "Cała w serduszka", pattern: "serduszka", gills: "serca", eyes: "ciemne" },
  arbuzowa: { text: "Soczysty, z pestkami", pattern: "pestki", gills: "listki", eyes: "ciemne" },
  kakaowa: { text: "Czekolada z mlekiem", pattern: "latki", gills: "puszyste", eyes: "bursztynowe" },
  koralowa: { text: "Mieszka na rafie", pattern: "paski", gills: "korale", eyes: "zielone" },
  panda: { text: "Czerń, biel i spokój", pattern: "latki", gills: "klasyczne", eyes: "ciemne" },
  teczowa: { text: "Wszystkie kolory naraz", pattern: "tecza", gills: "piorka", eyes: "dwa" },
  kosmiczna: { text: "Kawałek galaktyki", pattern: "galaktyka", gills: "gwiazdy", eyes: "niebieskie" },
  ognista: { text: "Gorący charakter", pattern: "plomienie", gills: "plomyki", eyes: "bursztynowe" },
};
/** Wygląd bez słowa „własny”, gotowy do narysowania. */
export function bodyOf(w: FullWear) {
  const own = BREEDS[w.color] ?? BREEDS.rozowa;
  return { pattern: w.pattern === "wlasny" ? own.pattern : w.pattern, gills: w.gills === "wlasne" ? own.gills : w.gills, eyes: w.eyes === "wlasne" ? own.eyes : w.eyes };
}
export const itemsOf = (slot: Slot) => Object.entries(WEAR[slot].items as Record<string, Item>);
export const needOf = (slot: Slot, id: string): Need | undefined => (WEAR[slot].items as Record<string, Item>)[id]?.need;

export const PET_NAME_MAX = 16;
/** Imię nadane przez właściciela albo to, z którym aksolotl przypłynął. */
export const petName = (name: string | undefined, w: FullWear) => name || WEAR.color.items[w.color].label;
/** Tyle serduszek dziennie wzmacnia więź. Więcej pieszczot też jest mile widzianych, ale niczego nie trzeba nabijać. */
export const BOND_DAILY = 12;
export const BONDS = [[0, "Dopiero się poznajecie"], [15, "Znajomi z laguny"], [40, "Dobrzy kumple"], [90, "Przyjaciele"], [150, "Nierozłączni"]] as const;
export function bondOf(n: number) {
  const at = BONDS.findLastIndex(([from]) => n >= from), next = BONDS[at + 1];
  return { level: at + 1, title: BONDS[at][1], next: next?.[0] ?? null, part: next ? (n - BONDS[at][0]) / (next[0] - BONDS[at][0]) : 1 };
}

export const isOpen = (need: Need | undefined, p: Progress, season: Season) =>
  !need || ((!need.season || need.season === season) && COUNTS.every((k) => p[k] >= (need[k] ?? 0)));
const days = (n: number) => (n === 1 ? "1 dzień" : `${n} dni`);
const few = (n: number) => { const d = n % 10, h = n % 100; return d >= 2 && d <= 4 && (h < 12 || h > 14); };
export const heartsWord = (n: number) => (n === 1 ? "serduszko" : few(n) ? "serduszka" : "serduszek");
/** Co jeszcze trzeba zrobić, np. „Jeszcze 20 kropli z lekcji”. */
export function needText(need: Need, p: Progress): string {
  if (need.season) return `Wraca ${SEASONS[need.season]}`;
  if (need.drops) return `Jeszcze ${need.drops - p.drops} ${dropsWord(need.drops - p.drops)}`;
  if (need.goals) return `Jeszcze ${days(need.goals - p.goals)} z celem`;
  if (need.bond) return `Jeszcze ${need.bond - p.bond} ${heartsWord(need.bond - p.bond)}`;
  return need.letters ? "Napisz list do siebie" : "Zrób kurs ze znajomymi";
}
export function dropsWord(n: number) { return n === 1 ? "kropla" : few(n) ? "krople" : "kropli"; }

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
export const NO_PROGRESS: Progress = { drops: 0, goals: 0, letters: 0, team: 0, bond: 0 };
