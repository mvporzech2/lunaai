// Wygląd postaci 3D. Zapisujemy tylko to, co użytkownik wybrał lub powiedział;
// resztę uzupełnia fullLook, żeby AI nie brało domyślnych cech za prawdziwe.
import type { Gender } from "./types.ts";

type Option = { label: string; hex?: string };
const define = <T extends Record<string, { label: string; options: Record<string, Option> }>>(t: T) => t;

export const LOOK = define({
  skin: { label: "Karnacja", options: {
    porcelain: { label: "bardzo jasna", hex: "#ffe3d3" }, light: { label: "jasna", hex: "#f9cdb0" }, warm: { label: "ciepła beżowa", hex: "#e8b08a" },
    olive: { label: "oliwkowa", hex: "#cd9a6c" }, brown: { label: "brązowa", hex: "#a06a43" }, dark: { label: "ciemna", hex: "#6b4229" },
  } },
  hairColor: { label: "Kolor włosów", options: {
    black: { label: "czarne", hex: "#23202b" }, dark_brown: { label: "ciemnobrązowe", hex: "#4a2f27" }, brown: { label: "brązowe", hex: "#7a4b32" },
    light_brown: { label: "jasnobrązowe", hex: "#a87648" }, blonde: { label: "blond", hex: "#dcb777" }, platinum: { label: "platynowe", hex: "#f2e6cb" },
    ginger: { label: "rude", hex: "#d9682f" }, auburn: { label: "kasztanowe", hex: "#8a3a27" }, red: { label: "czerwone", hex: "#c22f3d" },
    pink: { label: "różowe", hex: "#f08bb4" }, purple: { label: "fioletowe", hex: "#8a62c9" }, blue: { label: "niebieskie", hex: "#3f7fd6" },
    green: { label: "zielone", hex: "#3f9c74" }, gray: { label: "siwe", hex: "#a9adb8" }, white: { label: "białe", hex: "#f3f3f5" },
  } },
  hairStyle: { label: "Fryzura", options: {
    bald: { label: "bez włosów" }, buzz: { label: "na jeża" }, short: { label: "krótkie" }, bob: { label: "do ramion" }, long: { label: "długie" },
    ponytail: { label: "kucyk" }, bun: { label: "kok" }, braids: { label: "warkocze" }, afro: { label: "afro" }, headscarf: { label: "chusta" },
  } },
  hairTexture: { label: "Włosy", options: { straight: { label: "proste" }, wavy: { label: "falowane" }, curly: { label: "kręcone" } } },
  eyes: { label: "Oczy", options: {
    brown: { label: "brązowe", hex: "#7b4a2a" }, dark_brown: { label: "ciemnobrązowe", hex: "#43271b" }, hazel: { label: "piwne", hex: "#a3702f" },
    green: { label: "zielone", hex: "#4c9a5b" }, blue: { label: "niebieskie", hex: "#3f8fe0" }, gray: { label: "szare", hex: "#8797a8" },
  } },
  glasses: { label: "Okulary", options: { none: { label: "bez okularów" }, round: { label: "okrągłe" }, square: { label: "prostokątne" } } },
  freckles: { label: "Piegi", options: { no: { label: "bez piegów" }, yes: { label: "piegi" } } },
  facialHair: { label: "Zarost", options: { none: { label: "bez zarostu" }, mustache: { label: "wąsy" }, beard: { label: "broda" } } },
  outfit: { label: "Ubranie", options: { tshirt: { label: "koszulka" }, hoodie: { label: "bluza" }, shirt: { label: "koszula" }, dress: { label: "spódnica i koszula" }, jacket: { label: "kurtka" }, suit: { label: "garnitur" },
    // Te ubrania odblokowuje Garderoba (wardrobe.ts).
    stripes: { label: "koszulka w paski" }, checks: { label: "koszula w kratę" }, sweater: { label: "zimowy sweter" }, stars: { label: "bluza w gwiazdy" }, wave: { label: "bluza w fale" }, varsity: { label: "kurtka baseballowa" } } },
  outfitColor: { label: "Kolor ubrania", options: {
    white: { label: "biały", hex: "#f6f7fb" }, black: { label: "czarny", hex: "#2a2d3a" }, gray: { label: "szary", hex: "#9aa3b5" }, navy: { label: "granatowy", hex: "#2f4379" },
    blue: { label: "niebieski", hex: "#5b9be8" }, teal: { label: "morski", hex: "#2f9fae" }, green: { label: "zielony", hex: "#63ad7a" }, yellow: { label: "żółty", hex: "#ffc65c" },
    orange: { label: "pomarańczowy", hex: "#f58b4c" }, red: { label: "czerwony", hex: "#d8473b" }, pink: { label: "różowy", hex: "#f5a3bd" }, purple: { label: "fioletowy", hex: "#9a7bd6" },
  } },
});

export type LookKey = keyof typeof LOOK;
export type FullLook = { [K in LookKey]: keyof (typeof LOOK)[K]["options"] & string };
export type Look = Partial<FullLook>;
export const LOOK_KEYS = Object.keys(LOOK) as LookKey[];

export const option = (key: LookKey, value: string): Option => (LOOK[key].options as Record<string, Option>)[value];
export const lookLabel = (key: LookKey, value: string) => option(key, value).label;

/** Zostawia tylko znane pola i wartości. */
export function cleanLook(input: unknown): Look {
  const out: Record<string, string> = {};
  if (input && typeof input === "object") {
    for (const k of LOOK_KEYS) {
      const v = (input as Record<string, unknown>)[k];
      if (typeof v === "string" && Object.hasOwn(LOOK[k].options, v)) out[k] = v;
    }
  }
  return out as Look;
}

export function fullLook(look: Look, gender: Gender | null): FullLook {
  return {
    skin: "light", hairColor: "brown", hairTexture: "straight", eyes: "brown", glasses: "none", freckles: "no", facialHair: "none",
    hairStyle: gender === "female" ? "long" : gender === "male" ? "short" : "bob",
    outfit: gender === "male" ? "tshirt" : "hoodie", outfitColor: gender === "female" ? "yellow" : gender === "male" ? "teal" : "purple",
    ...look,
  };
}
