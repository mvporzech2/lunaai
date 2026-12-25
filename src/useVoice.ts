import { useEffect, useRef, useState } from "react";

type Result = { isFinal: boolean; 0: { transcript: string } };
export type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
export const Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
export const voiceReady = !!Speech;
export const VOICE_ERRORS: Record<string, string> = {
  "not-allowed": "Zezwól tej stronie na mikrofon w ustawieniach przeglądarki.", "service-not-allowed": "Ta przeglądarka blokuje rozpoznawanie mowy.",
  "audio-capture": "Nie widzę mikrofonu.", network: "Rozpoznawanie mowy wymaga internetu.", "language-not-supported": "Ta przeglądarka nie rozpoznaje polskiego.",
};

/** Dyktowanie na żywo: tekst od razu pojawia się w polu i można go poprawić przed wysłaniem. */
export function useVoice(onText: (t: string) => void, onError: (t: string) => void) {
  const [on, setOn] = useState(false);
  const active = useRef<Recognition | null>(null);
  const write = useRef(onText);
  write.current = onText;
  const drop = () => { const r = active.current; active.current = null; if (r) { r.onend = r.onresult = r.onerror = null; r.abort(); } };
  useEffect(() => drop, []);
  const start = (draft: string) => {
    if (active.current || !Speech) return;
    const r = (active.current = new Speech());
    r.lang = "pl-PL"; r.continuous = true; r.interimResults = true;
    const base = draft.trim() ? `${draft.trimEnd()} ` : "";
    r.onresult = (e) => {
      const said = Array.from(e.results, (x) => x[0].transcript.trim()).filter(Boolean).join(" ");
      write.current((base + (base ? said : said.charAt(0).toLocaleUpperCase("pl") + said.slice(1))).slice(0, 8000));
    };
    r.onerror = (e) => { if (VOICE_ERRORS[e.error]) onError(VOICE_ERRORS[e.error]); };
    r.onend = () => { active.current = null; setOn(false); };
    try { r.start(); setOn(true); } catch { active.current = null; }
  };
  /** Kończy od razu, żeby spóźniony wynik nie wpisał tekstu po wysłaniu. */
  const cancel = () => { drop(); setOn(false); };
  return { on, start, stop: () => active.current?.stop(), cancel };
}
