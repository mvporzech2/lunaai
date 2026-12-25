// Plany i przypomnienia: karta pod odpowiedzią Luny oraz całe miejsce w zakładce „Inne”.
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BellRing, Check, Plus, Trash2 } from "lucide-react";
import { diffDays } from "../shared/cycle.ts";
import type { Plan, Step } from "../shared/plans.ts";
import { api, message, today } from "./api.ts";
import { sure } from "./Ask.tsx";
import { feel } from "./feel.ts";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { isPushOn, needsInstall, pushOn, pushReady } from "./push.ts";
import { Choice, Modal, Page, useToast, Waiting } from "./ui.tsx";

// Jedna lista dla rozmowy i zakładki, żeby odhaczony krok od razu był odhaczony wszędzie.
let plans: Plan[] | undefined, loading: Promise<void> | null = null;
const watchers = new Set<() => void>();
export const setPlans = (list: Plan[] | undefined) => { plans = list; for (const w of watchers) w(); };
export const forgetPlans = () => setPlans(undefined);
const load = () => (loading ??= api<Plan[]>("GET", "/plans").then(setPlans).finally(() => { loading = null; }));
const usePlans = () => useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => plans);
export async function tickStep(plan: string, step: string, done: boolean) {
  const before = plans;
  setPlans(plans?.map((p) => (p.id === plan ? { ...p, steps: p.steps.map((s) => (s.id === step ? { ...s, done } : s)) } : p)));
  try { setPlans(await api<Plan[]>("PUT", `/plans/${plan}/steps/${step}`, { done })); } catch (e) { setPlans(before); throw e; }
}

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pl", { ...o, timeZone: "UTC" }).format(new Date(d));
const near = (d: string) => { const n = diffDays(d, today()); return n === 0 ? "dziś" : n === 1 ? "jutro" : n === 2 ? "pojutrze" : n === -1 ? "wczoraj" : fmt(d, { weekday: "long", day: "numeric", month: "long" }); };
const left = (d: string) => { const n = diffDays(d, today()); return n < 0 ? near(d) : n < 2 ? near(d) : `${fmt(d, { weekday: "long" })}, za ${n} dni`; };

function PlanBox({ plan, full = false }: { plan: Plan; full?: boolean }) {
  const toast = useToast(), now = today(), over = plan.date < now;
  const [adding, setAdding] = useState(false), [text, setText] = useState(""), [date, setDate] = useState(now), [busy, setBusy] = useState(false);
  const done = plan.steps.filter((s) => s.done).length;
  const tick = async (s: Step) => { if (!s.done && done + 1 === plan.steps.length) feel.done(); else feel.tick(); try { await tickStep(plan.id, s.id, !s.done); } catch (e) { toast(message(e)); } };
  const remove = async () => { if (!await sure({ title: plan.simple ? "Usunąć przypomnienie?" : "Usunąć ten plan?", what: plan.title, text: plan.simple ? "Luna już o tym nie przypomni." : "Zniknie razem z krokami i przypomnieniami.", yes: "Usuń" })) return; try { setPlans(await api("DELETE", `/plans/${plan.id}`)); } catch (e) { toast(message(e)); } };
  const add = async () => { setBusy(true); try { setPlans(await api("POST", `/plans/${plan.id}/steps`, { text, date })); setText(""); setAdding(false); } catch (e) { toast(message(e)); } setBusy(false); };
  return (
    <motion.article className="plan" layout={full} data-over={over} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94 }}>
      <header><span className="plan-day" aria-hidden="true">{fmt(plan.date, { day: "numeric" })}<small>{fmt(plan.date, { month: "short" })}</small></span>
        <div><h3>{plan.title}</h3><small>{left(plan.date)}{!plan.simple && `, zrobione ${done} z ${plan.steps.length}`}</small></div>
        {full && <button className="icon" aria-label={`Usuń: ${plan.title}`} onClick={() => void remove()}><Trash2 size={17} /></button>}</header>
      {!plan.simple && <i className="blk-bar" aria-hidden="true"><motion.i initial={false} animate={{ width: `${(done / Math.max(1, plan.steps.length)) * 100}%` }} /></i>}
      <ul>{plan.steps.map((s) => (
        <li key={s.id}><button type="button" role="checkbox" aria-checked={s.done} onClick={() => void tick(s)}><i>{s.done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 480, damping: 17 }}><Check size={15} strokeWidth={3.4} /></motion.span>}</i><span><b>{plan.simple ? "Zrobione" : s.text}</b>{!plan.simple && <small data-late={!s.done && s.date < now}>{near(s.date)}</small>}</span></button></li>))}</ul>
      {full && !plan.simple && !over && (adding ? (
        <form className="plan-add" onSubmit={(e) => { e.preventDefault(); void add(); }}><input autoFocus required maxLength={140} value={text} placeholder="Co jeszcze?" aria-label="Nowy krok" onChange={(e) => setText(e.target.value)} /><input type="date" required aria-label="Dzień" min={now} max={plan.date} value={date} onChange={(e) => setDate(e.target.value)} /><button className="primary small" disabled={busy || !text.trim()}>Dodaj</button></form>
      ) : <button type="button" className="quiet plan-bell" onClick={() => setAdding(true)}><Plus size={16} /> Dodaj krok</button>)}
      {!over && <Bell />}
    </motion.article>
  );
}
/** Zachęta do powiadomień. Znika, gdy są już włączone albo gdy przeglądarka ich nie ma. */
function Bell() {
  const toast = useToast(), [off, setOff] = useState(false);
  useEffect(() => { if (pushReady && !needsInstall) isPushOn().then((on) => setOff(!on), () => {}); }, []);
  if (!off) return null;
  return <button type="button" className="quiet plan-bell" onClick={async () => { try { await pushOn(); setOff(false); toast("Przypomnienia włączone."); } catch (e) { toast(message(e)); } }}><BellRing size={16} /> Przypominaj mi powiadomieniem</button>;
}

/** Plan pod odpowiedzią Luny. Usunięty plan po prostu się nie pokazuje. */
export function PlanUnder({ id }: { id: string }) {
  const plan = usePlans()?.find((p) => p.id === id);
  useEffect(() => { load().catch(() => {}); }, [id]);
  return plan ? <PlanBox plan={plan} /> : null;
}

export function PlansPage() {
  const toast = useToast(), list = usePlans(), now = today(), [adding, setAdding] = useState(false);
  useEffect(() => { load().catch((e) => toast(message(e))); }, [toast]);
  const next = list?.filter((p) => p.date >= now || (p.simple && !p.steps[0]?.done)) ?? [], past = list?.filter((p) => !next.includes(p)) ?? [];
  return (
    <Page className="plans">
      <BackToMore />
      <header className="page-top"><div><h1>Plany</h1><p className="muted">Napisz Lunie „mam sprawdzian w piątek”, a sama ułoży plan i przypomni o krokach.</p></div>
        {!!list?.length && <button className="primary small" onClick={() => setAdding(true)}><Plus size={18} /> Dodaj</button>}</header>
      {!list ? <Waiting rows={2} /> : !next.length && (
        <div className="blank"><Pluska size={150} act="notuje" /><h2>Nic nie jest zaplanowane</h2><p>Powiedz Lunie o sprawdzianie, wyjeździe albo czymś, o czym nie chcesz zapomnieć.</p><div className="set-actions"><a className="primary" href="#rozmowa">Napisz do Luny</a><button className="secondary" onClick={() => setAdding(true)}>Dodaj samodzielnie</button></div></div>)}
      <div className="plans-list"><AnimatePresence initial={false}>{next.map((p) => <PlanBox key={p.id} plan={p} full />)}</AnimatePresence></div>
      {!!past.length && <section><h2>Już za Tobą</h2><div className="plans-list">{past.toReversed().map((p) => <PlanBox key={p.id} plan={p} full />)}</div></section>}
      {adding && <NewPlan onClose={() => setAdding(false)} />}
    </Page>
  );
}
function NewPlan({ onClose }: { onClose: () => void }) {
  const toast = useToast(), [kind, setKind] = useState<"plan" | "simple">("plan"), [title, setTitle] = useState(""), [date, setDate] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { setPlans(await api("POST", "/plans", { title, date, simple: kind === "simple", ...(kind === "simple" && { steps: [{ date, text: title }] }) })); feel.done(); onClose(); } catch (e) { toast(message(e)); setBusy(false); } };
  return (
    <Modal title="Co planujesz?" onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Choice label="Rodzaj" options={[["plan", "Plan z krokami"], ["simple", "Jedno przypomnienie"]]} value={kind} onChange={setKind} />
        <label>{kind === "plan" ? "Do czego się przygotowujesz?" : "O czym przypomnieć?"}<input autoFocus required maxLength={80} value={title} placeholder={kind === "plan" ? "np. Sprawdzian z biologii" : "np. Oddać książkę do biblioteki"} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Kiedy?<input type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <button className="primary big" disabled={busy || !title.trim() || !date}>Zapisz</button>
      </form>
    </Modal>
  );
}
