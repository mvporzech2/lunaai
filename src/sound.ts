// Krótkie dźwięki lekcji, składane w przeglądarce, więc nie trzeba pobierać żadnych plików.
let ctx: AudioContext | undefined;
type Note = [hz: number, at: number, length: number];
function play(notes: Note[], type: OscillatorType, volume: number) {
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
