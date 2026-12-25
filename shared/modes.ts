// Tryby rozmowy: ta sama Luna, ale inny sposób rozmawiania. Wspólne dla serwera i przeglądarki.
export const MODES = {
  vent: { label: "Wygadaj się", text: "Słucham, bez dawania rad", ask: "Wyrzuć z siebie wszystko, co siedzi w głowie…" },
  storm: { label: "Burza pomysłów", text: "Dużo pomysłów, zero krytyki", ask: "Na co potrzebujesz pomysłów?" },
  decide: { label: "Podejmij decyzję", text: "Za, przeciw i co dalej", ask: "Nad czym się zastanawiasz?" },
  rehearse: { label: "Próba rozmowy", text: "Przećwicz coś trudnego", ask: "Z kim i o czym chcesz porozmawiać?" },
} as const;
export type Mode = keyof typeof MODES;
export const MODE_IDS = Object.keys(MODES) as Mode[];
