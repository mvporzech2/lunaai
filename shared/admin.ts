// Panel administratora: kształt danych wspólny dla serwera i ekranu.
import type { Gender, Relationship } from "./types.ts";

/** until: null oznacza blokadę na stałe. */
export type Block = { until: string | null; reason: string };
export type AdminUser = {
  id: string; email: string; name: string; age: number | null; minor: boolean; gender: Gender | null; height: number | null; relationship: Relationship | null;
  onboarded: boolean; pin: boolean; created: string; /** Wysłane wiadomości i data ostatniej. */ said: number; last: string | null; block: Block | null; /** Konto administratora. */ admin: boolean;
};
export type AdminList = { users: AdminUser[]; total: number };
export type AdminTalk = { id: string; title: string; updated: string; count: number };
export type AdminMessage = { id: string; mine: boolean; text: string; at: string; photo: string | null; /** Zdjęcie jeszcze istnieje. Po 30 dniach baza kasuje je sama. */ hasPhoto: boolean; support: string | null };
export type AdminPhoto = { id: string; at: string; until: string; talk: string };
export type AdminBottle = { id: string; text: string; sign: string; sent: string; opened: boolean; reported: boolean; sunk: boolean };
export const ADMIN_ACTIONS = {
  open: "Wejście do panelu", talk: "Odczytana rozmowa", photos: "Obejrzane zdjęcia", bottles: "Odczytane listy w butelce",
  edit: "Zmienione dane", block: "Zablokowane konto", unblock: "Odblokowane konto", remove: "Usunięte konto",
} as const;
export type AdminAction = keyof typeof ADMIN_ACTIONS;
export type AdminLog = { id: string; at: string; action: AdminAction; who: string; detail: string };
export const BLOCK_DAYS_MAX = 3650;
