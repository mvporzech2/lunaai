// Krótkie dźwięki aplikacji, składane w przeglądarce, więc nie trzeba pobierać żadnych plików.
const KEY = "luna-dzwieki";
export const soundsOn = () => localStorage.getItem(KEY) !== "nie";
export const setSounds = (on: boolean) => { localStorage.setItem(KEY, on ? "tak" : "nie"); if (on) soundPop(2); };
let ctx: AudioContext | undefined;
type Note = [hz: number, at: number, length: number];
function play(notes: Note[], type: OscillatorType, volume: number) {
  if (!soundsOn()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const start = ctx.currentTime + 0.02;
    for (const [hz, at, length] of notes) {
      const tone = ctx.createOscillator(), gain = ctx.createGain(), t = start + at;
      tone.type = type; tone.frequency.value = hz;
      // Szybkie wejście i łagodne wybrzmienie, inaczej słychać trzask.
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      tone.connect(gain).connect(ctx.destination);
      tone.start(t); tone.stop(t + length + 0.02);
    }
  } catch { /* bez dźwięku lekcja działa tak samo */ }
}
/** Jasny dzwonek w górę. */
export const soundRight = () => play([[659.25, 0, 0.22], [987.77, 0.1, 0.5], [1975.53, 0.1, 0.28]], "sine", 0.2);
/** Dwa miękkie, niskie tony w dół. */
export const soundWrong = () => play([[246.94, 0, 0.22], [185, 0.15, 0.4]], "triangle", 0.24);

// Dźwięki poza lekcją są dużo cichsze: mają być tłem, a nie sygnałem.
/** Bąbelek w górę przy wysłaniu wiadomości. */
export const soundSend = () => play([[523.25, 0, 0.09], [783.99, 0.05, 0.14]], "sine", 0.05);
/** Dwie miękkie krople, gdy Luna skończy odpowiadać. */
export const soundReply = () => play([[880, 0, 0.16], [659.25, 0.09, 0.3]], "sine", 0.04);
export const soundOpen = () => play([[392, 0, 0.12], [587.33, 0.06, 0.2]], "sine", 0.045);
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
/** Pęknięcie bąbelka. Kolejne numery to kolejne nuty spokojnej gamy. */
export const soundPop = (n = 0) => play([[SCALE[n % SCALE.length], 0, 0.16], [SCALE[n % SCALE.length] * 2, 0.02, 0.1]], "sine", 0.07);
/** Ciche mruczenie przy głaskaniu. */
export const soundPurr = () => play([0, 1, 2, 3, 4, 5, 6].map((i): Note => [i % 2 ? 148 : 164, i * 0.042, 0.05]), "triangle", 0.045);
/** Chrupanie przysmaku. */
export const soundMunch = () => play([[196, 0.95, 0.06], [174, 1.35, 0.06], [196, 1.75, 0.06], [174, 2.15, 0.06], [783.99, 2.7, 0.2]], "triangle", 0.09);
export const soundGiggle = () => play([[880, 0, 0.07], [1046.5, 0.1, 0.07], [880, 0.2, 0.07], [1174.66, 0.3, 0.12]], "sine", 0.06);
export const soundDone = () => play([[523.25, 0, 0.25], [659.25, 0.11, 0.25], [783.99, 0.22, 0.5]], "sine", 0.08);
