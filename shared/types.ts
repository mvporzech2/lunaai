import type { Look } from "./look.ts";
import type { Style } from "./keep.ts";
import type { FullWear } from "./wardrobe.ts";

export const GENDERS = { female: "Kobieta", male: "Mężczyzna", other: "Inna / nie podaję" } as const;
export const RELATIONSHIPS = {
  single: "Singiel / singielka", talking: "Ktoś na oku", relationship: "W związku",
  engaged: "Zaręczyny", married: "Małżeństwo", complicated: "To skomplikowane", private: "Nie podaję",
} as const;
export const CATEGORIES = {
  podstawowe: "Podstawowe", relacje: "Relacje i uczucia", szkola_praca: "Szkoła i praca",
  zainteresowania: "Zainteresowania", samopoczucie: "Samopoczucie", zdrowie: "Zdrowie",
  cele: "Cele i marzenia", wydarzenia: "Ważne wydarzenia", inne: "Inne",
} as const;
export type Gender = keyof typeof GENDERS;
export type Relationship = keyof typeof RELATIONSHIPS;
export type Category = keyof typeof CATEGORIES;

export type Me = {
  email: string; picture: string | null; onboarded: boolean;
  name: string; gender: Gender | null; age: number | null; height: number | null; relationship: Relationship | null; look: Look;
  minor: boolean; hasHealth: boolean;
  /** Czy aplikacja jest zablokowana PIN-em i czy powiadomienia mogą pokazywać szczegóły. */
  pin: boolean; pushDetails: boolean;
  style: Style; /** Rzeczy, które nosi Pluska. */ wear: FullWear;
};
export type Fact = { id: string; category: Category; label: string; value: string };
export type Person = { id: string; name: string; relation: string; summary: string; facts: Fact[] };
export type Summary = { facts: Fact[]; people: Person[] };
export type Conversation = { id: string; title: string; updated_at: string };
export type Message = { id: string; role: "user" | "assistant"; content: string; meta: ChatMeta };
export type ChatAction = { kind: "note" | "person" | "health" | "profile" | "look" | "date" | "plan" | "calm"; text: string };
export type SupportKind = "crisis" | "violence" | "emergency";
export type ChatMeta = { actions?: ChatAction[]; support?: SupportKind; /** Numer zdjęcia dołączonego do wiadomości. */ photo?: string };
