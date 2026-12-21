import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, BellRing, BookOpen, CalendarCheck, ChevronRight, Droplets, Layers, Lock, Sparkles, Star, Trash2, Waves } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { gentleStreak, KEEP_DAYS, LEVELS, type Card, type Course, type CourseInfo, type Exercise, type LearnHome, type Level } from "../shared/learn.ts";
import { LANGUAGES, languageCards, languageLesson, UNITS, type Lang } from "../shared/languages.ts";
import { api, message, today } from "./api.ts";
import { isPushOn, needsInstall, pushOn, pushReady } from "./push.ts";
import { LessonPlayer } from "./Lesson.tsx";
import { BackToMore } from "./More.tsx";
import { Pluska, PluskaSays } from "./Pluska.tsx";
import { Choice, Modal, Page, useToast } from "./ui.tsx";

const COLORS = ["#12778a", "#c4453a", "#6a4fc0", "#a86400"];
const SIDE = [0, 46, 70, 46, 0, -46, -70, -46];
const pretty = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "long" }).format(new Date(d.length === 10 ? `${d}T12:00` : d));
const left = (iso: string) => { const n = Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000); return n <= 1 ? "znika w ciągu doby" : `znika za ${n} dni`; };

type PathUnit = { title: string; lessons: { id: string; title: string }[]; explain?: string; cards: Card[]; day?: string };
type Open = { id: string; title: string; units: PathUnit[]; items: (lesson: string) => Exercise[]; exam?: string | null };

function openLanguage(lang: Lang): Open {
  return {
    id: lang, title: LANGUAGES[lang].name, units: UNITS.map((u, i) => ({ ...u, cards: languageCards(lang, i) })),
    items: (id) => { const [u, l] = id.split("-").map(Number); return languageLesson(lang, u, l); },
  };
}

export function LearnPage({ me }: { me: Me }) {
  const toast = useToast();
  const [home, setHome] = useState<LearnHome>(), [open, setOpen] = useState<Open | null>(null), [form, setForm] = useState<{ topic?: string; exam?: string } | null>(null);
  const load = useCallback(() => api<LearnHome>("GET", "/learn").then(setHome, (e) => toast(message(e))), [toast]);
  useEffect(() => { void load(); }, [load]);
  // Kurs powstaje na serwerze. Tu tylko zaglądamy, jak idzie.
  const building = home?.courses.some((c) => c.status === "building");
  useEffect(() => { if (!building) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [building, load]);

  const enter = async (c: CourseInfo) => {
    try { const full = await api<Course>("GET", `/learn/${c.id}`); setOpen({ id: full.id, title: full.title, units: full.units, exam: full.exam, items: (id) => full.units.flatMap((u) => u.lessons).find((l) => l.id === id)?.items ?? [] }); }
    catch (e) { toast(message(e)); void load(); }
  };
  const remove = async (c: CourseInfo) => { if (c.status !== "failed" && !confirm(`Usunąć kurs „${c.title}”?`)) return; try { await api("DELETE", `/learn/${c.id}`); } catch (e) { toast(message(e)); } void load(); };
  if (open) return <Path key={open.id} open={open} stars={home?.stars[open.id] ?? {}} onBack={() => setOpen(null)} onChange={load} />;

  const streak = gentleStreak(home?.stats.days ?? [], today()), now = home?.stats.days.includes(today());
  const total = UNITS.reduce((n, u) => n + u.lessons.length, 0);
  return (
    <Page className="learn">
      <BackToMore />
      <header className="learn-top">
        <h1>Nauka</h1>
        <div className="learn-stats"><span title="Krople za skończone lekcje"><Droplets size={18} /> {home?.stats.xp ?? 0}<small> kropli</small></span><span data-kind="days" title="Dni nauki. Dzień przerwy niczego nie kasuje."><Waves size={18} /> {streak}<small> {streak === 1 ? "dzień" : "dni"}</small></span></div>
      </header>
      <PluskaSays mood={building ? "think" : now ? "proud" : "happy"}>{building ? "Układam Twój kurs. Możesz spokojnie wyjść z aplikacji, nic się nie zgubi." : now ? "Dzisiejsza lekcja już za Tobą. Jeszcze jedna?" : streak ? "Dobrze Cię widzieć! Pięć minut i wracasz do swoich spraw." : "Jestem Pluska. Wybierz język i zaczynamy, jedna lekcja trwa około trzech minut."}</PluskaSays>

      {home?.exams.filter((x) => !home.courses.some((c) => c.exam === x.date)).map((x) => (
        <button key={x.title + x.date} className="exam-card" onClick={() => setForm({ topic: x.title, exam: x.date })}><CalendarCheck size={22} /><span><b>{x.title}</b> {pretty(x.date)}. Ułożyć plan nauki?</span><ChevronRight size={18} /></button>
      ))}

      {!!home?.courses.length && <section><h2>Twoje kursy</h2><ul className="courses"><AnimatePresence initial={false}>
        {home.courses.map((c) => (
          <motion.li key={c.id} layout data-status={c.status} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
            {c.status === "building" ? <Building c={c} /> : c.status === "failed"
              ? <><Pluska size={64} mood="sad" /><div><h3>{c.topic}</h3><p>{c.error}</p></div></>
              : <button className="course-go" onClick={() => void enter(c)}><Sparkles size={22} /><div><h3>{c.title}</h3><p>{c.done} z {c.total} lekcji, {left(c.expires)}{c.exam ? `, sprawdzian ${pretty(c.exam)}` : ""}</p><div className="mini-bar"><i style={{ width: `${(c.done / Math.max(1, c.total)) * 100}%` }} /></div></div><ChevronRight size={20} /></button>}
            <button className="icon" aria-label={`Usuń kurs: ${c.title}`} onClick={() => void remove(c)}><Trash2 size={17} /></button>
          </motion.li>
        ))}
      </AnimatePresence></ul></section>}

      <section><h2>Języki</h2>
        <div className="langs">
          {(Object.keys(LANGUAGES) as Lang[]).map((l, i) => {
            const done = Object.keys(home?.stars[l] ?? {}).length;
            return (
              <motion.button key={l} className="lang" style={{ "--c": LANGUAGES[l].color } as React.CSSProperties} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, type: "spring", stiffness: 240, damping: 20 }} whileTap={{ y: 4 }} onClick={() => setOpen(openLanguage(l))}>
                <b aria-hidden="true">{l.toUpperCase()}</b><span>{LANGUAGES[l].name}</span><small>{done ? `${done} z ${total} lekcji` : "Zacznij od zera"}</small><div className="mini-bar"><i style={{ width: `${(done / total) * 100}%` }} /></div>
              </motion.button>
            );
          })}
        </div>
      </section>

      <button className="else" onClick={() => setForm({})}><Sparkles size={24} /><span><b>Naucz się czegoś innego</b><small>Historia, gitara, biologia na jutro. Luna ułoży kurs na dowolny temat.</small></span></button>
      <AnimatePresence>{form && <NewCourse me={me} start={form} ready={home?.ready ?? true} onClose={() => setForm(null)} onMade={() => { setForm(null); void load(); }} />}</AnimatePresence>
    </Page>
  );
}

function Building({ c }: { c: CourseInfo }) {
  const toast = useToast(), [on, setOn] = useState<boolean>();
  useEffect(() => { isPushOn().then(setOn, () => setOn(false)); }, []);
  return (
    <><Pluska size={78} mood="think" /><div className="building"><h3>{c.title}</h3><p role="status">{c.stage}…</p>
      <div className="mini-bar big" role="progressbar" aria-label="Postęp tworzenia kursu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.progress * 100)}><motion.i initial={false} animate={{ width: `${Math.max(6, c.progress * 100)}%` }} transition={{ duration: 1.2 }} /></div>
      <small>Zwykle trwa to od 2 do 5 minut. {on ? "Wyślę powiadomienie, gdy skończę." : "Możesz wyjść, kurs i tak powstanie."}</small>
      {on === false && pushReady && !needsInstall && <button className="quiet notify" onClick={() => void pushOn().then(() => setOn(true), (e) => toast(message(e)))}><BellRing size={16} /> Powiadom mnie, gdy będzie gotowy</button>}
      {on === false && needsInstall && <small>Na iPhonie powiadomienia działają po dodaniu Luny do ekranu początkowego.</small>}
    </div></>
  );
}

const IDEAS = ["Podstawy gry na gitarze", "Druga wojna światowa", "Jak działa czarna dziura", "Pierwsza pomoc", "Podstawy programowania w Pythonie", "Mitologia grecka"];
function NewCourse({ me, start, ready, onClose, onMade }: { me: Me; start: { topic?: string; exam?: string }; ready: boolean; onClose: () => void; onMade: () => void }) {
  const toast = useToast();
  const [topic, setTopic] = useState(start.topic ?? ""), [level, setLevel] = useState<Level>(start.exam ? "some" : "start"), [goal, setGoal] = useState<"fun" | "exam">(start.exam ? "exam" : "fun"), [exam, setExam] = useState(start.exam ?? ""), [notes, setNotes] = useState(""), [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { await api("POST", "/learn", { topic, level, notes, exam: goal === "exam" ? exam : null }); onMade(); }
    catch (e) { toast(message(e)); setBusy(false); }
  };
  return (
    <Modal title="Naucz się czegoś innego" onClose={onClose}>
      {!ready && <p className="notice">Luna-1.5 Learn nie jest jeszcze połączona. Kursy językowe działają bez niej.</p>}
      <form className="form" onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <label>Czego chcesz się nauczyć?<input autoFocus value={topic} maxLength={120} placeholder="np. fotosynteza" onChange={(e) => setTopic(e.target.value)} /></label>
        {!start.topic && <div className="ideas">{IDEAS.map((i) => <button type="button" key={i} onClick={() => setTopic(i)}>{i}</button>)}</div>}
        <fieldset><legend>Ile już wiesz?</legend><Choice label="Poziom" options={Object.entries(LEVELS) as [Level, string][]} value={level} onChange={setLevel} /></fieldset>
        <fieldset><legend>Po co się uczysz?</legend><Choice label="Cel" options={[["fun", "Z ciekawości"], ["exam", "Mam sprawdzian"]]} value={goal} onChange={setGoal} /></fieldset>
        {goal === "exam" && <label>Kiedy masz sprawdzian?<input type="date" required min={today()} value={exam} onChange={(e) => setExam(e.target.value)} /></label>}
        <label>{goal === "exam" ? "Co będzie na sprawdzianie? (nieobowiązkowe)" : "Na czym Ci najbardziej zależy? (nieobowiązkowe)"}<textarea rows={3} maxLength={1500} value={notes} placeholder={goal === "exam" ? "Wpisz zagadnienia albo wklej notatki z lekcji" : "np. chcę zagrać jedną prostą piosenkę"} onChange={(e) => setNotes(e.target.value)} /></label>
        <small className="muted">Kurs układa Luna-1.5 Learn. Dostaje tylko to, co wpiszesz tutaj{me.minor ? " i informację, że masz mniej niż 18 lat" : ""}, bez Twojego imienia i rozmów. Nie wpisuj danych osobowych. Luna może się mylić, a kurs znika po {KEEP_DAYS} dniach.</small>
        <button className="primary big" disabled={busy || !ready || topic.trim().length < 2 || (goal === "exam" && !exam)}><Sparkles size={18} /> {busy ? "Zaczynam…" : "Ułóż mój kurs"}</button>
      </form>
    </Modal>
  );
}

function Path({ open, stars: saved, onBack, onChange }: { open: Open; stars: Record<string, number>; onBack: () => void; onChange: () => Promise<void> }) {
  const toast = useToast();
  const [stars, setStars] = useState(saved), [lesson, setLesson] = useState<{ id: string; title: string; items: Exercise[] } | null>(null), [cards, setCards] = useState<PathUnit | null>(null), [read, setRead] = useState<PathUnit | null>(null);
  const all = open.units.flatMap((u) => u.lessons), next = all.findIndex((l) => !stars[l.id]);
  const finish = async (right: number, total: number) => {
    const id = lesson!.id;
    try {
      const r = await api<{ stars: number; xp: number }>("POST", `/learn/${open.id}/done`, { lesson: id, right, total });
      setStars((s) => ({ ...s, [id]: Math.max(s[id] ?? 0, r.stars) }));
      void onChange();
      return r;
    } catch (e) { toast(message(e)); return null; }
  };
  let step = -1;
  return (
    <Page className="learn path-page">
      <header className="path-top"><button className="icon" aria-label="Wróć do Nauki" onClick={onBack}><ArrowLeft size={22} /></button><h1>{open.title}</h1><span className="muted">{Object.keys(stars).length} z {all.length}</span></header>
      {next < 0 && <PluskaSays mood="proud">{open.exam ? "Cały materiał za Tobą. Powodzenia na sprawdzianie!" : "Cały kurs za Tobą! Możesz wracać do lekcji po trzy gwiazdki."}</PluskaSays>}
      {open.units.map((u, n) => (
        <section key={u.title} className="path-unit" style={{ "--c": COLORS[n % COLORS.length] } as React.CSSProperties}>
          <div className="unit-head"><div><small>Dział {n + 1}{u.day ? `, plan na ${pretty(u.day)}` : ""}</small><h2>{u.title}</h2></div>
            <div>{u.explain && <button onClick={() => setRead(u)}><BookOpen size={18} /> Wyjaśnienie</button>}<button onClick={() => setCards(u)}><Layers size={18} /> Fiszki</button></div></div>
          <ol className="path">
            {u.lessons.map((l) => {
              step++;
              const i = step, now = i === next, locked = next >= 0 && i > next, got = stars[l.id] ?? 0;
              return (
                <li key={l.id} style={{ "--x": `${SIDE[i % SIDE.length]}px` } as React.CSSProperties}>
                  {now && <motion.span className="start-tag" animate={{ y: [0, -6, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>Start</motion.span>}
                  <motion.button className="node" data-state={got ? "done" : now ? "now" : "locked"} disabled={locked} aria-label={`Lekcja ${i + 1}: ${l.title}${locked ? ", zablokowana" : got ? `, gwiazdki: ${got} z 3` : ""}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16, delay: Math.min(i, 8) * 0.05 }} whileTap={{ y: 5 }} onClick={() => setLesson({ ...l, items: open.items(l.id) })}>
                    {locked ? <Lock size={24} /> : <Star size={30} fill="currentColor" />}
                  </motion.button>
                  <span className="node-name">{l.title}</span>
                  <span className="node-stars" aria-hidden="true">{[1, 2, 3].map((s) => <Star key={s} size={13} fill="currentColor" data-on={s <= got} />)}</span>
                  {now && <Pluska size={92} className="path-pluska" />}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {lesson && <LessonPlayer key={lesson.id} title={lesson.title} items={lesson.items} onClose={() => setLesson(null)} onDone={finish} />}
      {read && <Modal title={read.title} onClose={() => setRead(null)}><div className="explain">{read.explain!.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div><p className="muted">Ten tekst napisała Luna-1.5 Learn. Ważne rzeczy sprawdź w podręczniku.</p></Modal>}
      {cards && <Modal title={`Fiszki: ${cards.title}`} onClose={() => setCards(null)}><Cards cards={cards.cards} /></Modal>}
    </Page>
  );
}

function Cards({ cards }: { cards: Card[] }) {
  const [deck, setDeck] = useState(cards), [back, setBack] = useState(false), [known, setKnown] = useState(0);
  const c = deck[0];
  if (!c) return <div className="cards-end"><Pluska size={130} mood="proud" /><h3>Umiesz wszystkie!</h3><button className="secondary" onClick={() => { setDeck(cards); setKnown(0); setBack(false); }}>Jeszcze raz</button></div>;
  const move = (ok: boolean) => { setBack(false); setDeck((d) => (ok ? d.slice(1) : [...d.slice(1), d[0]])); if (ok) setKnown((k) => k + 1); };
  return (
    <div className="flash">
      <p className="muted">Umiesz {known} z {cards.length}</p>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={`${c.front}${known}${deck.length}`} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }}>
          <motion.button className="flash-card" onClick={() => setBack(!back)} aria-label={back ? `Odpowiedź: ${c.back}` : `${c.front}. Naciśnij, żeby odwrócić`} animate={{ rotateY: back ? 180 : 0 }} transition={{ type: "spring", stiffness: 160, damping: 20 }}>
            <span>{c.front}<small>Naciśnij, żeby odwrócić</small></span><span className="flash-back">{c.back}</span>
          </motion.button>
        </motion.div>
      </AnimatePresence>
      <div className="flash-go"><button className="secondary" onClick={() => move(false)}>Powtórzę</button><button className="primary" onClick={() => move(true)}>Umiem</button></div>
    </div>
  );
}
