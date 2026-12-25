// Czucie aplikacji: ciche dźwięki i lekkie wibracje. Oba da się wyłączyć w Profilu, a wybór zostaje na tym urządzeniu.
import { soundDone, soundGiggle, soundMunch, soundOpen, soundPurr, soundPop, soundReply, soundSend, soundsOn, setSounds } from "./sound.ts";

const KEY = "luna-wibracje";
/** iPhone nie pozwala stronom wibrować, więc tam tego ustawienia nie pokazujemy. */
export const canShake = typeof navigator !== "undefined" && "vibrate" in navigator && matchMedia("(pointer: coarse)").matches;
export const shakes = () => localStorage.getItem(KEY) !== "nie";
export const setShakes = (on: boolean) => { localStorage.setItem(KEY, on ? "tak" : "nie"); if (on) shake(14); };
export { setSounds, soundsOn };
const shake = (ms: number | number[]) => { if (canShake && shakes()) navigator.vibrate(ms); };

export const feel = {
  /** Lekkie dotknięcie bez dźwięku, np. zmiana zakładki. */
  tap: () => shake(7),
  send: () => { shake(10); soundSend(); },
  reply: () => { shake(6); soundReply(); },
  open: () => { shake(9); soundOpen(); },
  tick: () => { shake(12); soundPop(3); },
  pop: (n = 0) => { shake(9); soundPop(n); },
  purr: () => { shake(5); soundPurr(); },
  munch: () => { shake([8, 900, 8, 380, 8]); soundMunch(); },
  giggle: () => { shake([8, 40, 8, 40, 8]); soundGiggle(); },
  done: () => { shake([12, 50, 18]); soundDone(); },
};
