import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, Droplet, Footprints, HeartHandshake, Moon, Plus, SmartphoneNfc, Star, Trash2, Waves } from "lucide-react";
import { addDays } from "../shared/cycle.ts";
import { GOAL_ICONS, goalEffect, type Goal, type GoalIcon } from "../shared/goals.ts";
import type { Mood } from "../shared/life.ts";
import { api, message, today } from "./api.ts";
import { BackToMore } from "./More.tsx";
import { Choice, Modal, Page, useToast } from "./ui.tsx";
import { sure } from "./Ask.tsx";

export const GOAL_PIC: Record<GoalIcon, typeof Star> = { sleep: Moon, water: Droplet, move: Footprints, read: BookOpen, phone: SmartphoneNfc, people: HeartHandshake, calm: Waves, star: Star };
const IDEAS: [string, GoalIcon, number][] = [["Śpię co najmniej 8 godzin", "sleep", 5], ["Piję 6 szklanek wody", "water", 5], ["Idę na spacer", "move", 3], ["Czytam 10 stron", "read", 4], ["Odkładam telefon godzinę przed snem", "phone", 4], ["Dzwonię do kogoś bliskiego", "people", 1]];
const letter = (d: string) => new Intl.DateTimeFormat("pl", { weekday: "narrow", timeZone: "UTC" }).format(new Date(d)).toUpperCase();
const long = (d: string) => new Intl.DateTimeFormat("pl", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d));
const perWeekText = (n: number) => (n === 7 ? "codziennie" : n === 1 ? "raz w tygodniu" : `${n} dni w tygodniu`);

export function GoalsPage() {
  const toast = useToast(), now = today();
  const [goals, setGoals] = useState<Goal[]>(), [moods, setMoods] = useState<Mood[]>([]), [adding, setAdding] = useState<{ title: string; icon: GoalIcon; perWeek: number } | null>(null);
  useEffect(() => { api<Goal[]>("GET", "/goals").then(setGoals, (e) => toast(message(e))); api<Mood[]>("GET", "/moods").then(setMoods, () => {}); }, [toast]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6));
  const toggle = async (g: Goal, date: string) => {
    const done = !g.days.includes(date), before = goals;
    setGoals((all) => all?.map((x) => (x.id === g.id ? { ...x, days: done ? [...x.days, date] : x.days.filter((d) => d !== date) } : x)));
    try { await api("PUT", `/goals/${g.id}/${date}`, { done }); } catch (e) { setGoals(before); toast(message(e)); }
  };
  const remove = async (g: Goal) => { if (!(await sure({ title: "Usunąć ten cel?", what: g.title, text: "Zniknie razem z całą historią.", yes: "Usuń" }))) return; try { setGoals(await api<Goal[]>("DELETE", `/goals/${g.id}`)); } catch (e) { toast(message(e)); } };
  const today7 = goals?.filter((g) => g.days.includes(now)).length ?? 0;
  return (
    <Page className="goals">
      <BackToMore />
      <header className="page-top"><div><h1>Cele</h1><p className="muted">{goals?.length ? (today7 === goals.length ? "Dzisiaj wszystko zrobione. Możesz odpocząć." : "Małe rzeczy, które robią różnicę. Dzień przerwy niczego nie psuje.") : "Wybierz jedną małą rzecz na początek."}</p></div>
        {!!goals?.length && <button className="primary small" onClick={() => setAdding({ title: "", icon: "star", perWeek: 5 })}><Plus size={18} /> Dodaj cel</button>}</header>
      <ul className="goal-list"><AnimatePresence initial={false}>
        {goals?.map((g) => {
          const Icon = GOAL_PIC[g.icon], done = g.days.includes(now), count = week.filter((d) => g.days.includes(d)).length, effect = goalEffect(g, moods);
          return (
            <motion.li key={g.id} layout className="card goal" data-done={done} data-icon={g.icon} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }}>
              <div className="goal-main">
                <motion.button className="goal-check" aria-pressed={done} aria-label={`${g.title}: ${done ? "zrobione dzisiaj" : "zaznacz na dzisiaj"}`} whileTap={{ scale: 0.86 }} onClick={() => void toggle(g, now)}>
                  <AnimatePresence mode="wait" initial={false}><motion.span key={String(done)} initial={{ scale: 0, rotate: -50 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}>{done ? <Check size={28} strokeWidth={3} /> : <Icon size={25} />}</motion.span></AnimatePresence>
                </motion.button>
                <div><h2>{g.title}</h2><p className="muted">{count >= g.perWeek ? "Cel na ten tydzień osiągnięty" : `${count} z ${g.perWeek} w ostatnich 7 dniach`}, razem {g.days.length}</p></div>
                <button className="icon" aria-label={`Usuń cel: ${g.title}`} onClick={() => void remove(g)}><Trash2 size={17} /></button>
              </div>
              <div className="goal-week">{week.map((d) => <button key={d} aria-pressed={g.days.includes(d)} aria-label={`${long(d)}: ${g.days.includes(d) ? "zrobione" : "niezrobione"}`} onClick={() => void toggle(g, d)}><i />{letter(d)}</button>)}</div>
              {effect !== null && Math.abs(effect) >= 0.3 && <p className="goal-effect">{effect > 0 ? `W dni z tym celem Twój nastrój jest wyższy średnio o ${effect.toFixed(1).replace(".", ",")} punktu.` : "W dni z tym celem nastrój bywa trochę niższy. Może warto go ułatwić?"}</p>}
            </motion.li>
          );
        })}
      </AnimatePresence></ul>
      {goals && goals.length < 4 && <section><h2>{goals.length ? "Pomysły na kolejny" : "Od czego zacząć?"}</h2><div className="goal-ideas">
        {IDEAS.filter(([t]) => !goals.some((g) => g.title === t)).map(([title, icon, perWeek], i) => { const Icon = GOAL_PIC[icon]; return <motion.button key={title} data-icon={icon} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} whileTap={{ scale: 0.97 }} onClick={() => setAdding({ title, icon, perWeek })}><Icon size={22} /><span>{title}<small>{perWeekText(perWeek)}</small></span></motion.button>; })}
      </div>{!goals.length && <button className="quiet" onClick={() => setAdding({ title: "", icon: "star", perWeek: 5 })}>Wymyślę coś innego</button>}</section>}
      {adding && <NewGoal start={adding} onClose={() => setAdding(null)} onSaved={(g) => { setGoals(g); setAdding(null); }} />}
    </Page>
  );
}

function NewGoal({ start, onClose, onSaved }: { start: { title: string; icon: GoalIcon; perWeek: number }; onClose: () => void; onSaved: (g: Goal[]) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(start.title), [icon, setIcon] = useState(start.icon), [perWeek, setPerWeek] = useState(start.perWeek), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { onSaved(await api<Goal[]>("POST", "/goals", { title, icon, perWeek })); } catch (e) { toast(message(e)); setBusy(false); } };
  return (
    <Modal title="Nowy cel" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label>Co chcesz robić?<input autoFocus value={title} maxLength={60} placeholder="np. Rozciągam się rano" onChange={(e) => setTitle(e.target.value)} /></label>
        <fieldset><legend>Rodzaj</legend><Choice label="Rodzaj celu" options={Object.entries(GOAL_ICONS) as [GoalIcon, string][]} value={icon} onChange={setIcon} /></fieldset>
        <label>Ile dni w tygodniu wystarczy? <b>{perWeekText(perWeek)}</b><input type="range" min={1} max={7} value={perWeek} onChange={(e) => setPerWeek(Number(e.target.value))} /></label>
        <button className="primary big" disabled={busy || !title.trim()}>Dodaj cel</button>
      </form>
    </Modal>
  );
}
