import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FACTORS, MOODS, type Factor, type Mood } from "../shared/life.ts";
import { api, message, today } from "./api.ts";
import { useToast } from "./ui.tsx";

const FACE = ["#ff9c8c", "#ffbd9b", "#ffd98a", "#b4e3cf", "#7fd3d1"];
/** Buźka: im lepszy nastrój, tym wyżej kąciki ust. */
export function Face({ score, size = 44 }: { score: number; size?: number }) {
  const bend = (score - 3) * 4.2, y = 31 - bend / 2.6;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 3C34 2 45 11 45 23S36 45 24 45S3 36 3 24S13 4 24 3Z" fill={FACE[score - 1]} />
      <g stroke="#1d2a4b" strokeWidth="2.6" strokeLinecap="round" fill="none">
        {score === 5 ? <><path d="M14 20q2.5-3.4 5 0" /><path d="M29 20q2.5-3.4 5 0" /></> : <><path d="M16.5 18.4v1.4" /><path d="M31.5 18.4v1.4" /></>}
        <path d={`M15.5 ${y}Q24 ${y + bend * 1.3} 32.5 ${y}`} />
      </g>
    </svg>
  );
}

/** Jedno stuknięcie zapisuje nastrój, resztę można dopisać albo pominąć. */
export function MoodPicker({ mood, onSaved, compact = false }: { mood: Mood | null; onSaved: (all: Mood[]) => void; compact?: boolean }) {
  const toast = useToast();
  const [value, setValue] = useState<Mood>(mood ?? { date: today(), score: 0, factors: [], note: "" });
  const save = async (next: Mood) => {
    const before = value;
    setValue(next);
    try { onSaved(await api<Mood[]>("PUT", `/moods/${next.date}`, { score: next.score, factors: next.factors, note: next.note })); }
    catch (e) { setValue(before); toast(message(e)); }
  };
  const toggle = (f: Factor) => void save({ ...value, factors: value.factors.includes(f) ? value.factors.filter((x) => x !== f) : [...value.factors, f] });
  return (
    <div className="mood">
      <div className="faces" role="radiogroup" aria-label="Nastrój dzisiaj">
        {MOODS.map((label, i) => (
          <motion.button type="button" key={label} role="radio" aria-checked={value.score === i + 1} data-dim={!!value.score && value.score !== i + 1}
            whileHover={{ y: -3 }} whileTap={{ scale: 0.88 }} animate={{ scale: value.score === i + 1 ? 1.1 : 1 }} onClick={() => void save({ ...value, score: i + 1 })}>
            <Face score={i + 1} size={compact ? 40 : 48} /><span>{label}</span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence initial={false}>
        {!!value.score && !compact && (
          <motion.div className="mood-more" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}>
            <fieldset><legend>Co na to wpłynęło?</legend>
              {(Object.entries(FACTORS) as [Factor, string][]).map(([k, label]) => (
                <motion.button key={k} type="button" className="chip" whileTap={{ scale: 0.92 }} aria-pressed={value.factors.includes(k)} onClick={() => toggle(k)}>{label}</motion.button>
              ))}
            </fieldset>
            <label className="day-note">Notatka<textarea rows={2} maxLength={500} defaultValue={value.note} onBlur={(e) => { const note = e.target.value.trim(); if (note !== value.note) void save({ ...value, note }); }} /></label>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
