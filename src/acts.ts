// Animacje aksolotla. Każda to funkcja czasu, która zwraca pozę, więc przejścia między nimi są zawsze płynne,
// a rekwizyty (props.tsx) pojawiają się obok. Bez Reacta, żeby dało się to sprawdzić testem.

/** Poza: przesunięcia w jednostkach rysunku 200×200, kąty w stopniach. Ręce: 0 w dół, 110 w górę na zewnątrz, ujemne do środka. */
export type Pose = {
  x: number; y: number; r: number; sx: number; sy: number; hr: number; hx: number; hy: number; la: number; ra: number;
  /** Jak mocno machają skrzela i ogon. */ gill: number; tail: number;
  /** Dokąd patrzą oczy i jak bardzo są zamknięte (1). */ px: number; py: number; lid: number;
  /** Usta: uśmiech od -1 do 1, otwarcie od 0 do 1, szerokość. */ smile: number; open: number; w: number;
};
export const REST: Pose = { x: 0, y: 0, r: 0, sx: 1, sy: 1, hr: 0, hx: 0, hy: 0, la: 0, ra: 0, gill: 9, tail: 9, px: 0, py: 0, lid: 0, smile: 0.7, open: 0, w: 15 };
export type Eyes = "zwykle" | "radosne" | "spiace" | "wielkie" | "oczko" | "gwiazdy" | "serca" | "zawrot";
export type Group = "idle" | "listen" | "think" | "talk" | "joy" | "comfort" | "sad" | "sleep" | "tap" | "care";
export type Act = { name: string; group: Group; secs: number; eyes?: Eyes; prop?: string; pose: (t: number) => Partial<Pose> };

const { sin, cos, PI, abs, max, min } = Math;
/** Fala o okresie s sekund. */
const w = (t: number, s: number, shift = 0) => sin((t / s + shift) * 2 * PI);
/** Płynne wejście od a do b. */
const ramp = (t: number, a: number, b: number) => { const k = max(0, min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Pojawia się w a, znika w b. */
const bump = (t: number, a: number, b: number, soft = 0.35) => ramp(t, a, a + soft) * (1 - ramp(t, b - soft, b));
const float = (t: number, much = 4) => -much + much * w(t, 3.4);
/** Obie ręce trzymają coś przed brzuchem. */
const HOLD = { la: -72, ra: -72 };

export const ACTS = {
  // ---------- gdy nic się nie dzieje ----------
  plywa: { name: "Unosi się na wodzie", group: "idle", secs: 5, pose: (t) => ({ y: float(t, 5), la: 8 + 8 * w(t, 3), ra: 8 + 8 * w(t, 3, 0.2) }) },
  rozglada: { name: "Rozgląda się", group: "idle", secs: 5, pose: (t) => { const s = bump(t, 0.4, 2.2) - bump(t, 2.6, 4.5); return { y: float(t, 2), hr: s * 8, hx: s * 4, px: s * 5, smile: 0.5 }; } },
  macha: { name: "Macha do Ciebie", group: "idle", secs: 3.6, eyes: "radosne", pose: (t) => ({ y: float(t, 2), ra: 112 + 24 * w(t, 0.5), hr: -5, open: 0.5, smile: 1 }) },
  ziewa: { name: "Ziewa", group: "idle", secs: 4, pose: (t) => { const k = bump(t, 0.6, 3, 0.8); return { y: -5 * k, sy: 1 + 0.04 * k, open: k, smile: 0.2, w: 15 - 4 * k, lid: k, ra: -95 * k, hy: -3 * k, gill: 5 }; } },
  przeciaga: { name: "Przeciąga się", group: "idle", secs: 4, eyes: "radosne", pose: (t) => { const k = bump(t, 0.3, 3.3, 0.9); return { sy: 1 + 0.08 * k, sx: 1 - 0.04 * k, la: 128 * k, ra: 128 * k, r: 5 * k * w(t, 1.6), smile: 0.8 }; } },
  babelki: { name: "Puszcza bąbelki", group: "idle", secs: 6, prop: "babelki", pose: (t) => ({ y: float(t, 3), open: 0.3 + 0.25 * w(t, 0.9), w: 6, smile: 0.1, py: -3, hy: -2 }) },
  obrot: { name: "Robi piruet", group: "idle", secs: 3.2, eyes: "radosne", pose: (t) => ({ sx: cos(ramp(t, 0.2, 2.6) * 4 * PI), y: -10 * bump(t, 0.1, 2.8), la: 70, ra: 70, smile: 1 }) },
  podskakuje: { name: "Podskakuje", group: "idle", secs: 3.6, pose: (t) => { const j = abs(sin(t * 5.2)); return { y: -18 * j, sy: 0.93 + 0.1 * j, sx: 1.05 - 0.06 * j, la: 60 * j, ra: 60 * j, smile: 1, open: 0.3 * j }; } },
  rybka: { name: "Bawi się z rybką", group: "idle", secs: 7, prop: "rybka", pose: (t) => { const a = (t / 3.5) * 2 * PI; return { y: float(t, 2), px: 5 * cos(a), py: 4 * sin(a), hr: 6 * cos(a), smile: 1, open: 0.25, ra: 40 + 20 * w(t, 1.2) }; } },
  czyta: { name: "Czyta książkę", group: "idle", secs: 8, prop: "ksiazka", eyes: "zwykle", pose: (t) => ({ ...HOLD, y: float(t, 1), py: 4, px: -4 + 8 * ((t / 1.6) % 1), hr: 2 * w(t, 5), hy: 2, smile: 0.4 }) },
  herbata: { name: "Pije herbatę", group: "idle", secs: 7, prop: "herbata", pose: (t) => { const k = bump(t, 2, 4.4, 0.7); return { la: -78, ra: -78, y: float(t, 1), lid: k, hr: -4 * k, hy: 2 * k, smile: 0.6, open: 0.15 * k, w: 15 - 5 * k }; } },
  nuci: { name: "Nuci pod nosem", group: "idle", secs: 6, prop: "nuty", eyes: "radosne", pose: (t) => ({ hr: 7 * w(t, 1.8), r: 2 * w(t, 1.8), y: float(t, 2), open: 0.25 + 0.2 * w(t, 0.7), w: 7, smile: 0.4 }) },
  muszelki: { name: "Żongluje muszelkami", group: "idle", secs: 6, prop: "muszelki", pose: (t) => ({ la: 35 + 30 * w(t, 0.9), ra: 35 - 30 * w(t, 0.9), py: -5, px: 3 * w(t, 0.9), smile: 0.8, open: 0.2 }) },
  balon: { name: "Trzyma balonik", group: "idle", secs: 6, prop: "balon", pose: (t) => ({ y: -8 + 5 * w(t, 2.8), ra: 100 + 5 * w(t, 2.8), px: 4, py: -4, r: 2 * w(t, 2.8), smile: 1 }) },
  sluchawki: { name: "Słucha muzyki", group: "idle", secs: 7, prop: "sluchawki", eyes: "radosne", pose: (t) => ({ hy: 3 * abs(sin(t * 5.6)), hr: 6 * w(t, 2.24), la: 20 + 18 * w(t, 1.12), ra: 20 - 18 * w(t, 1.12), smile: 0.9 }) },
  kicha: { name: "Kicha", group: "idle", secs: 3.4, prop: "kichniecie", pose: (t) => { const up = bump(t, 0.4, 1.5, 0.5), go = bump(t, 1.4, 2, 0.12); return { hr: -9 * up + 14 * go, hy: -4 * up + 7 * go, lid: max(up * 0.6, go), open: 0.35 * up + 0.7 * go, w: 9, smile: 0, la: -80 * go, ra: -80 * go, gill: 9 + 24 * go }; } },
  zdjecie: { name: "Robi zdjęcie", group: "idle", secs: 5, prop: "aparat", eyes: "oczko", pose: (t) => ({ la: -88, ra: -88, hr: 5 * bump(t, 0.4, 3.4), y: float(t, 1), smile: 1 }) },
  rysuje: { name: "Rysuje", group: "idle", secs: 7, prop: "rysunek", pose: (t) => ({ ra: -60 + 14 * w(t, 0.7), la: -66, py: 5, px: 3 * w(t, 0.7), hr: -4, hy: 2, smile: 0.5 + 0.3 * w(t, 3) }) },
  jojo: { name: "Bawi się jojo", group: "idle", secs: 6, prop: "jojo", pose: (t) => ({ ra: 62 + 12 * w(t, 1.5), py: 1 + 5 * abs(sin((t / 1.5) * PI)), px: 5, hr: 4, smile: 0.9 }) },
  ciastko: { name: "Je ciastko", group: "idle", secs: 5.5, prop: "ciastko", eyes: "radosne", pose: (t) => ({ la: -100, ra: -100, y: float(t, 1), open: 0.22 + 0.22 * w(t, 0.42), w: 12, smile: 0.5, hy: 1.5 * w(t, 0.42) }) },
  hulahop: { name: "Kręci hula-hop", group: "idle", secs: 6, prop: "hulahop", pose: (t) => ({ x: 7 * w(t, 0.8), hr: -5 * w(t, 0.8), la: 95, ra: 95, smile: 1, open: 0.25 }) },
  // ---------- gdy piszesz ----------
  slucha: { name: "Słucha uważnie", group: "listen", secs: 5, pose: (t) => ({ hr: 9 + 2 * w(t, 3), py: 3, px: -3, y: float(t, 2), smile: 0.5 }) },
  kiwa: { name: "Kiwa głową", group: "listen", secs: 4, pose: (t) => ({ hy: 5 * abs(sin(t * 3)), y: float(t, 1), py: 2, smile: 0.7 }) },
  notuje: { name: "Notuje", group: "listen", secs: 6, prop: "notes", pose: (t) => { const look = bump(t, 3, 4.6); return { la: -70, ra: -64 + 8 * w(t, 0.35) * (1 - look), py: 5 - 6 * look, hy: 2 - 2 * look, smile: 0.4 }; } },
  ucho: { name: "Nadstawia ucha", group: "listen", secs: 4.5, pose: (t) => ({ hr: 12, hx: 5, ra: 84 + 3 * w(t, 1.4), px: 4, r: 3, gill: 16, smile: 0.4 }) },
  // ---------- gdy Luna myśli ----------
  mysli: { name: "Zastanawia się", group: "think", secs: 5, prop: "kropki", pose: (t) => ({ la: -108, px: 4, py: -5, hr: 5 + 2 * w(t, 2.6), y: float(t, 2), smile: 0.1, w: 10 }) },
  lupa: { name: "Szuka z lupą", group: "think", secs: 6, prop: "lupa", eyes: "wielkie", pose: (t) => ({ x: 6 * w(t, 3), ra: -60, hr: 5 * w(t, 3), px: 5 * w(t, 3), py: 3, smile: 0.2, w: 9 }) },
  klawiatura: { name: "Sprawdza w komputerze", group: "think", secs: 6, prop: "laptop", pose: (t) => ({ la: -70 + 9 * w(t, 0.24), ra: -70 - 9 * w(t, 0.24), py: 5, hy: 2, px: 2 * w(t, 1.8), smile: 0.3 }) },
  zarowka: { name: "Wpada na pomysł", group: "think", secs: 5, prop: "zarowka", pose: (t) => { const on = ramp(t, 2, 2.25); return { py: -5, px: 2 * (1 - on), la: -100 * (1 - on), ra: 115 * on, y: -9 * bump(t, 2, 2.8, 0.2), open: 0.5 * on, smile: 0.1 + 0.9 * on }; } },
  gwiazdy: { name: "Patrzy w gwiazdy", group: "think", secs: 6, prop: "niebo", pose: (t) => ({ hr: -7 + 5 * w(t, 6), py: -6, px: 4 * w(t, 6), y: float(t, 3), smile: 0.6 }) },
  // ---------- gdy Luna odpowiada ----------
  mowi: { name: "Opowiada", group: "talk", secs: 4.5, pose: (t) => ({ open: 0.32 + 0.3 * w(t, 0.38) * (0.6 + 0.4 * w(t, 1.3)), y: float(t, 2), hr: 3 * w(t, 2.2), smile: 0.6 }) },
  gestykuluje: { name: "Mówi z zapałem", group: "talk", secs: 4.5, pose: (t) => ({ open: 0.35 + 0.33 * w(t, 0.34), la: 48 + 34 * w(t, 1.1), ra: 48 + 34 * w(t, 1.1, 0.35), hr: 4 * w(t, 1.6), y: float(t, 3), smile: 0.8 }) },
  tablica: { name: "Tłumaczy przy tablicy", group: "talk", secs: 6, prop: "tablica", pose: (t) => ({ open: 0.3 + 0.28 * w(t, 0.4), ra: 78 + 14 * w(t, 1.8), px: 4 * bump(t, 1, 3.2), hr: 3, smile: 0.6 }) },
  // ---------- radość ----------
  klaszcze: { name: "Klaszcze", group: "joy", secs: 3.5, eyes: "radosne", pose: (t) => { const c = abs(sin(t * 8)); return { la: -78 - 34 * c, ra: -78 - 34 * c, y: -8 * abs(sin(t * 4)), open: 0.7, smile: 1, w: 18, gill: 16 }; } },
  konfetti: { name: "Sypie konfetti", group: "joy", secs: 4.5, prop: "konfetti", eyes: "radosne", pose: (t) => ({ la: 122 + 10 * w(t, 0.6), ra: 122 + 10 * w(t, 0.6, 0.5), y: -10 * abs(sin(t * 4.4)), open: 0.8, smile: 1, w: 19 }) },
  serca: { name: "Wysyła serduszka", group: "joy", secs: 5, prop: "serca", eyes: "serca", pose: (t) => ({ la: -90, ra: -90, hr: 6 * w(t, 2), y: float(t, 4), smile: 1 }) },
  puchar: { name: "Podnosi puchar", group: "joy", secs: 5, prop: "puchar", eyes: "gwiazdy", pose: (t) => ({ la: 118, ra: 118, y: -6 * abs(sin(t * 3.4)), open: 0.6, smile: 1, w: 18 }) },
  taniec: { name: "Tańczy", group: "joy", secs: 5, prop: "nuty", eyes: "radosne", pose: (t) => ({ x: 9 * w(t, 1.1), r: 6 * w(t, 1.1), y: -7 * abs(sin(t * 5.7)), la: 65 + 45 * w(t, 1.1), ra: 65 - 45 * w(t, 1.1), smile: 1, open: 0.35, tail: 22 }) },
  salto: { name: "Robi salto", group: "joy", secs: 3, eyes: "radosne", pose: (t) => ({ r: 360 * ramp(t, 0.35, 1.5), y: -34 * sin(PI * ramp(t, 0.2, 1.65)), sy: 1 - 0.1 * bump(t, 0, 0.36, 0.15) - 0.08 * bump(t, 1.6, 2, 0.15), la: 90, ra: 90, smile: 1, open: 0.5 }) },
  okulary: { name: "Zakłada okulary", group: "joy", secs: 4.5, prop: "okulary", pose: (t) => ({ hr: 7 * w(t, 2.2), ra: 90 * bump(t, 0.2, 1.4), la: 20, smile: 0.9, w: 13, y: float(t, 2) }) },
  // ---------- gdy jest ciężko ----------
  przytula: { name: "Przytula", group: "comfort", secs: 6, prop: "poduszka", eyes: "spiace", pose: (t) => { const k = ramp(t, 0.3, 1.4); return { la: 75 - 165 * k, ra: 75 - 165 * k, r: 2.5 * w(t, 3), hr: 4 * w(t, 3), hy: 3 * k, smile: 0.6, gill: 5 }; } },
  chusteczka: { name: "Podaje chusteczkę", group: "comfort", secs: 6, prop: "chusteczka", pose: (t) => ({ ra: 46 + 5 * w(t, 2.4), hr: 7, px: 3, py: 2, smile: 0.3, w: 11, gill: 5, y: float(t, 2) }) },
  lampka: { name: "Świeci lampką", group: "comfort", secs: 7, prop: "lampka", pose: (t) => ({ ra: 74 + 3 * w(t, 3), hr: 3 * w(t, 4), px: 3, y: float(t, 3), smile: 0.5, gill: 5 }) },
  parasol: { name: "Trzyma parasol", group: "comfort", secs: 7, prop: "parasol", pose: (t) => ({ ra: 88, y: float(t, 2), hr: -3, px: -3, smile: 0.5, gill: 5, r: 1.5 * w(t, 4) }) },
  smutna: { name: "Smuci się razem z Tobą", group: "sad", secs: 5, pose: (t) => ({ hy: 4, hr: 3 * w(t, 4), py: 4, smile: -0.7, w: 11, gill: 3, tail: 3, la: -20, ra: -20 }) },
  // ---------- sen ----------
  spi: { name: "Śpi", group: "sleep", secs: 9, prop: "zzz", eyes: "spiace", pose: (t) => ({ sy: 1 + 0.025 * w(t, 4), sx: 1 - 0.015 * w(t, 4), hr: 6, hy: 4, smile: 0.4, w: 8, gill: 3, tail: 2, la: -30, ra: -30 }) },
  szlafmyca: { name: "Śni w szlafmycy", group: "sleep", secs: 9, prop: "szlafmyca", eyes: "spiace", pose: (t) => ({ y: -4 + 4 * w(t, 4.5), hr: -6 + 2 * w(t, 4.5), open: 0.16 + 0.14 * w(t, 4.5), w: 6, smile: 0.2, gill: 3, tail: 3, la: -84, ra: -84 }) },
  // ---------- gdy ją dotkniesz ----------
  laskotki: { name: "Ma łaskotki", group: "tap", secs: 2.4, eyes: "radosne", pose: (t) => ({ x: 4 * w(t, 0.16), r: 4 * w(t, 0.32), la: -60 + 20 * w(t, 0.2), ra: -60 - 20 * w(t, 0.2), open: 0.8, smile: 1, w: 18, gill: 20 }) },
  zawrot: { name: "Kręci jej się w głowie", group: "tap", secs: 3.4, prop: "gwiazdki", eyes: "zawrot", pose: (t) => ({ hr: 10 * w(t, 1.4), hx: 5 * cos((t / 1.4) * 2 * PI), r: 4 * w(t, 1.4, 0.2), open: 0.2, smile: -0.2, w: 10, la: 30, ra: 30 }) },
  zdziwienie: { name: "Jest zaskoczona", group: "tap", secs: 2.6, prop: "wykrzyknik", eyes: "wielkie", pose: (t) => { const k = bump(t, 0, 1.4, 0.15); return { y: -14 * k, sy: 1 + 0.07 * k, la: 80 * k, ra: 80 * k, open: 0.55, w: 7, smile: 0, gill: 9 + 18 * k }; } },
  // ---------- gdy się nim opiekujesz (nigdy nie losują się same) ----------
  glaskany: { name: "Rozpływa się od głaskania", group: "care", secs: 3, eyes: "radosne", pose: (t) => ({ hr: 7 * w(t, 2.2), hy: 4, y: 2 * w(t, 2.2), sy: 0.975 + 0.012 * w(t, 1.1), sx: 1.02, smile: 1, w: 16, gill: 18, tail: 20, la: -18, ra: -18 }) },
  zajada: { name: "Zajada przysmak", group: "care", secs: 3.4, prop: "jedzenie-truskawka", pose: (t) => { const want = bump(t, 0.2, 0.95, 0.2), chew = bump(t, 1, 3.2, 0.2); return { open: 0.95 * want + chew * (0.16 + 0.16 * w(t, 0.38)), py: -4 * want, px: 3 * want, hy: -3 * want + 1.6 * chew * w(t, 0.38), lid: 0.75 * chew, smile: 0.7, w: 15, la: 30 * want, ra: 30 * want }; } },
  piatka: { name: "Przybija piątkę", group: "care", secs: 2.2, prop: "piatka", eyes: "radosne", pose: (t) => { const k = bump(t, 0, 1.8, 0.25), hit = bump(t, 0.25, 0.7, 0.15); return { ra: 112 * k, x: 6 * hit, r: 4 * hit, y: -10 * hit, open: 0.7, smile: 1, w: 18 }; } },
  kapiel: { name: "Bierze kąpiel z pianą", group: "care", secs: 5, prop: "gabka", eyes: "radosne", pose: (t) => ({ hr: 6 * w(t, 1.6), x: 3 * w(t, 0.8), la: 60 + 24 * w(t, 0.8), ra: 60 - 24 * w(t, 0.8), smile: 1, open: 0.3, w: 17 }) },
  pilka: { name: "Odbija piłkę głową", group: "care", secs: 5.4, prop: "pilka", pose: (t) => { const hit = max(0, cos((t / 0.9) * 2 * PI)) ** 4; return { y: 5 * hit, sy: 1 - 0.05 * hit, py: -5 + 3 * hit, hy: 3 * hit, la: 45 + 12 * w(t, 0.9), ra: 45 - 12 * w(t, 0.9), smile: 1, open: 0.3 }; } },
  calus: { name: "Posyła całusa", group: "care", secs: 2.6, prop: "calus", eyes: "oczko", pose: (t) => { const k = bump(t, 0.1, 1, 0.25); return { w: 15 - 9 * k, open: 0.22 * k, smile: 0.9 - 0.8 * k, ra: -98 * k + 60 * bump(t, 1, 2.2), hr: 6, y: float(t, 2) }; } },
  tuli: { name: "Tuli się do Ciebie", group: "care", secs: 3.6, prop: "serca", eyes: "spiace", pose: (t) => { const k = ramp(t, 0.2, 0.9) * (1 - ramp(t, 3, 3.5)); return { sx: 1 + 0.12 * k, sy: 1 + 0.12 * k, y: 6 * k, la: 95 - 70 * k, ra: 95 - 70 * k, hr: 8 * k + 2 * w(t, 1.8), smile: 1, gill: 6 }; } },
} satisfies Record<string, Act>;
export type ActId = keyof typeof ACTS;
export const ACT_IDS = Object.keys(ACTS) as ActId[];
export const actsOf = (group: Group) => ACT_IDS.filter((id) => ACTS[id].group === group);

/** Losuje następną animację z grupy tak, żeby ta sama nie wracała, dopóki nie pokażą się inne. */
export function deck(random = Math.random) {
  const left = new Map<Group, ActId[]>();
  let last: ActId | null = null;
  return (group: Group): ActId => {
    let pile = left.get(group) ?? [];
    if (!pile.length) {
      pile = actsOf(group).map((id) => [random(), id] as const).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
      if (pile.length > 1 && pile[0] === last) pile.push(pile.shift()!);
    }
    left.set(group, pile.slice(1));
    return (last = pile[0]);
  };
}

const SAD = /smutn|p[łl]acz|p[łl]aka|boj[eę]\s+si[eę]|przykro|samotn|zmar[łl]|umar[łl]|rozsta|zerwa|nie\s+daj[eę]\s+rady|najgorsz|okropn|k[łl][oó]c|pok[łl][oó]ci|stresu|zranił|zawali|źle\s+mi|beznadziej/iu;
const GLAD = /uda[łl]o|zda[łl][ea]?m|zdane|super|świetn|cudown|wspania[łl]|najleps|hur+a|jupi|wygra|dosta[łl][ea]?m\s+si[eę]|ciesz[eę]|szcz[eę][śs]liw|zakocha|kocham|gratul|brawo/iu;
/** Nastrój wiadomości, po którym aksolotl dobiera reakcję. Smutek ma pierwszeństwo, żeby nigdy nie tańczyła przy złych wieściach. */
export const toneOf = (text: string): "comfort" | "joy" | null => (SAD.test(text) || /\bnie\s+(zda|uda)[łl]/iu.test(text) ? "comfort" : GLAD.test(text) ? "joy" : null);
