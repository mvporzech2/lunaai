// Opcje dziennika zdrowia. Klucze trafiają do bazy i do narzędzi AI.
export const LOG_GROUPS = {
  flow: { label: "Krwawienie", multi: false, adult: false, options: { spotting: "Plamienie", light: "Skąpe", medium: "Średnie", heavy: "Obfite" } },
  mood: {
    label: "Nastrój", multi: true, adult: false,
    options: { calm: "Spokój", happy: "Radość", energetic: "Energia", sad: "Smutek", anxious: "Niepokój", irritated: "Rozdrażnienie", swings: "Huśtawka nastrojów", tired: "Zmęczenie" },
  },
  symptoms: {
    label: "Objawy", multi: true, adult: false,
    options: { cramps: "Skurcze", headache: "Ból głowy", backache: "Ból pleców", breasts: "Tkliwe piersi", bloating: "Wzdęcia", acne: "Trądzik", nausea: "Nudności", insomnia: "Bezsenność", cravings: "Zachcianki", ovulation_pain: "Ból owulacyjny" },
  },
  discharge: { label: "Śluz", multi: false, adult: false, options: { dry: "Brak", sticky: "Lepki", creamy: "Kremowy", eggwhite: "Jak białko jajka", watery: "Wodnisty", unusual: "Nietypowy" } },
  activity: { label: "Aktywność", multi: true, adult: false, options: { walk: "Spacer", run: "Bieganie", gym: "Siłownia", yoga: "Joga", swim: "Pływanie", dance: "Taniec" } },
  sex: { label: "Współżycie", multi: true, adult: true, options: { protected: "Z zabezpieczeniem", unprotected: "Bez zabezpieczenia", high_drive: "Wysokie libido", low_drive: "Niskie libido" } },
} as const;

export type LogGroup = keyof typeof LOG_GROUPS;
export type DayLog = { date: string; tags: Partial<Record<LogGroup, string[]>>; note: string; temperature: number | null; weight: number | null };

export function cleanTags(input: unknown, adult: boolean): DayLog["tags"] {
  const out: DayLog["tags"] = {};
  if (!input || typeof input !== "object") return out;
  for (const [key, group] of Object.entries(LOG_GROUPS) as [LogGroup, (typeof LOG_GROUPS)[LogGroup]][]) {
    if (group.adult && !adult) continue;
    const raw = (input as Record<string, unknown>)[key];
    if (!Array.isArray(raw)) continue;
    const valid = [...new Set(raw)].filter((v): v is string => typeof v === "string" && Object.hasOwn(group.options, v));
    if (valid.length) out[key] = group.multi ? valid : valid.slice(0, 1);
  }
  return out;
}
export const tagLabel = (group: LogGroup, key: string) => (LOG_GROUPS[group].options as Record<string, string>)[key] ?? key;
