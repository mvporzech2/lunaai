// Notatki z zakładki Informacje trzymane w pamięci karty: przy ponownym wejściu widać je od razu, a świeże dociągają się w tle.
// Nic nie trafia na dysk, a wylogowanie, blokada PIN-em i zmiana konta czyszczą wszystko.
import type { ImportantDate } from "../shared/life.ts";
import type { Me, Summary } from "../shared/types.ts";
import { api } from "./api.ts";
import { loadFace } from "./faceStore.ts";
import { warmFigure } from "./figure.ts";

type Notes = { summary?: Summary; dates?: ImportantDate[] };
const PATHS = { summary: "/summary", dates: "/dates" } as const;
let owner = "", kept: Notes = {}, life = 0;
const waiting: { [K in keyof Notes]?: Promise<Notes[K]> } = {};

export const forgetNotes = () => { owner = ""; kept = {}; life++; delete waiting.summary; delete waiting.dates; };
const mine = (who: string) => { if (owner !== who) { forgetNotes(); owner = who; } return kept; };

export const keptNotes = (who: string): Readonly<Notes> => mine(who);
export function keepNotes<K extends keyof Notes>(who: string, key: K, value: Notes[K]) { mine(who)[key] = value; delete waiting[key]; }
/** Pobiera świeże dane. „shared” pozwala dołączyć do pobierania, które już trwa, np. zaczętego w zakładce Inne. */
export function fetchNotes<K extends keyof Notes>(who: string, key: K, shared = false): Promise<NonNullable<Notes[K]>> {
  mine(who);
  const now = waiting[key] as Promise<NonNullable<Notes[K]>> | undefined;
  if (shared && now) return now;
  const mark = life, run: Promise<NonNullable<Notes[K]>> = api<NonNullable<Notes[K]>>("GET", PATHS[key]).then((v) => {
    // Spóźniona odpowiedź nie nadpisuje nowszej ani danych innego konta.
    if (mark === life && waiting[key] === (run as unknown)) kept[key] = v;
    return v;
  }).finally(() => { if (waiting[key] === (run as unknown)) delete waiting[key]; });
  (waiting as Record<string, unknown>)[key] = run;
  return run;
}

/** Przygotowuje zakładkę, zanim ktoś w nią kliknie. „figure” dokłada postać 3D, czyli kilkaset kilobajtów przy pierwszym razie. */
export function warmInfo(me: Me, figure: boolean) {
  for (const k of ["summary", "dates"] as const) if (!keptNotes(me.email)[k]) void fetchNotes(me.email, k, true).catch(() => {});
  if (figure) void loadFace(me.email).catch(() => null).then((f) => warmFigure(me.look, me.gender, f?.kind));
}
