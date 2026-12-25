// Charakter Luny: ton, długość odpowiedzi i to, czy Pluska siedzi przy rozmowie.
import { motion } from "motion/react";
import type { Me } from "../shared/types.ts";
import { LENGTHS, TEMPERS, type Length, type Style, type Temper } from "../shared/keep.ts";
import type { ActId } from "./acts.ts";
import { api, message } from "./api.ts";
import { Pluska } from "./Pluska.tsx";
import { useToast } from "./ui.tsx";

const FACE: Record<Temper, ActId> = { usual: "macha", calm: "herbata", fun: "okulary", direct: "notuje" };
const SAMPLE: Record<Temper, string> = {
  usual: "Rozumiem, że ten tydzień Cię zmęczył. Zacznijmy od jednej rzeczy, która dziś poszła dobrze.",
  calm: "Oddychaj spokojnie. Nigdzie się nie spieszymy, opowiedz tyle, ile chcesz.",
  fun: "Poniedziałek znowu udawał, że się znacie? Dobrze, rozbrójmy go po kawałku.",
  direct: "Zacznij od najtrudniejszego zadania i daj sobie na nie 25 minut. Reszta pójdzie szybciej.",
};
export function StyleSettings({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast(), s = me.style;
  const change = async (part: Partial<Style>) => {
    const style = { ...s, ...part };
    setMe({ ...me, style });
    try { await api("PUT", "/style", style); } catch (e) { setMe(me); toast(message(e)); }
  };
  return (
    <section className="card setting">
      <h2>Charakter Luny</h2>
      <p className="muted">Wybierz, jak Luna ma z Tobą rozmawiać. W trudnych chwilach zawsze jest spokojna i mówi wszystko, co ważne.</p>
      <div className="tempers" role="radiogroup" aria-label="Charakter Luny">
        {(Object.keys(TEMPERS) as Temper[]).map((t) => (
          <motion.button key={t} role="radio" aria-checked={s.temper === t} whileTap={{ scale: 0.96 }} onClick={() => void change({ temper: t })}>
            <Pluska size={74} act={FACE[t]} /><b>{TEMPERS[t].label}</b><small>{TEMPERS[t].text}</small>
          </motion.button>
        ))}
      </div>
      <motion.p key={s.temper} className="sample" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><small>Na przykład</small>{SAMPLE[s.temper]}</motion.p>
      <h3>Długość odpowiedzi</h3>
      <div className="themes" role="radiogroup" aria-label="Długość odpowiedzi">
        {(Object.keys(LENGTHS) as Length[]).map((l) => <motion.button key={l} role="radio" aria-checked={s.length === l} whileTap={{ scale: 0.95 }} onClick={() => void change({ length: l })}>{LENGTHS[l]}</motion.button>)}
      </div>
      <label className="check"><input type="checkbox" checked={s.buddy} onChange={(e) => void change({ buddy: e.target.checked })} /><span>Aksolotl towarzyszy mi w rozmowie</span></label>
    </section>
  );
}
