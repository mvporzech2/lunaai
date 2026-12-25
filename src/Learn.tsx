import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, BellRing, BookOpen, Camera, CalendarCheck, Check, ClipboardCheck, FileUp, ChevronRight, Droplet, Droplets, Layers, Lock, Play, RotateCcw, Sparkles, Star, Trash2, UserPlus, Waves } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { gentleStreak, KEEP_DAYS, LEVELS, mockTest, NOTES_MAX, type Card, type Course, type CourseInfo, type Exercise, type LearnHome, type Level } from "../shared/learn.ts";
import { LANGUAGES, languageCards, languageLesson, UNITS, type Lang } from "../shared/languages.ts";
import { api, message, today } from "./api.ts";
import { isPushOn, needsInstall, pushOn, pushReady } from "./push.ts";
import { LessonPlayer } from "./Lesson.tsx";
import { Bubbles, Sea, SeasonFx } from "./Scene.tsx";
import { addDays } from "../shared/cycle.ts";
import { BackToMore } from "./More.tsx";
import { Pluska, PluskaSays } from "./Pluska.tsx";
import { Choice, Gen, Modal, Page, useToast } from "./ui.tsx";
import { sure } from "./Ask.tsx";
import { shrink } from "./picture.ts";
import { readNotes } from "./readFile.ts";
import { forgetInvite, InviteBox, invited, JoinBox, TeamCard } from "./Team.tsx";
import type { Team } from "../shared/team.ts";
import { seasonOf } from "../shared/wardrobe.ts";

const COLORS = ["#12778a", "#c4453a", "#6a4fc0", "#a86400"];
const SIDE = [0, 52, 80, 52, 0, -52, -80, -52], STEP = 176;
const HELLO: Record<Lang, string> = { en: "hello", de: "hallo", es: "hola", fr: "salut", it: "ciao" };
/** Łagodna linia przez środki kolejnych lekcji działu. */
const trail = (xs: number[]) => xs.map((x, i) => (i ? `C${xs[i - 1]} ${(i - 0.45) * STEP + 37} ${x} ${(i - 0.55) * STEP + 37} ${x} ${i * STEP + 37}` : `M${x} 37`)).join("");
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

export function LearnPage({ me, onTask }: { me: Me; /** Zdjęcie zadania trafia do rozmowy z Luną. */ onTask: (photo: string) => void }) {
  const toast = useToast();
  const [home, setHome] = useState<LearnHome>(), [open, setOpen] = useState<Open | null>(null), [form, setForm] = useState<{ topic?: string; exam?: string; files?: File[] } | null>(null);
  const task = useRef<HTMLInputElement>(null), pages = useRef<HTMLInputElement>(null);
  const [teams, setTeams] = useState<Team[]>([]), [joining, setJoining] = useState(invited);
  const loadTeams = useCallback(() => api<Team[]>("GET", "/teams").then(setTeams, () => {}), []);
  const load = useCallback(() => { void loadTeams(); return api<LearnHome>("GET", "/learn").then(setHome, (e) => toast(message(e))); }, [toast, loadTeams]);
  // Link może trafić do karty, w której Nauka jest już otwarta.
  useEffect(() => { const see = () => { const c = invited(); if (c) { setOpen(null); setJoining(c); } }; addEventListener("hashchange", see); return () => removeEventListener("hashchange", see); }, []);
  useEffect(() => { void load(); }, [load]);
  // Kurs powstaje na serwerze. Tu tylko zaglądamy, jak idzie.
  const building = home?.courses.some((c) => c.status === "building");
  useEffect(() => { if (!building) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [building, load]);

  const enter = async (c: Pick<CourseInfo, "id">) => {
    try { const full = await api<Course>("GET", `/learn/${c.id}`); setOpen({ id: full.id, title: full.title, units: full.units, exam: full.exam, items: (id) => full.units.flatMap((u) => u.lessons).find((l) => l.id === id)?.items ?? [] }); }
    catch (e) { toast(message(e)); void load(); }
  };
  const again = async (c: CourseInfo) => { try { await api("POST", `/learn/${c.id}/retry`); } catch (e) { toast(message(e)); } void load(); };
  const remove = async (c: CourseInfo) => { if (c.status !== "failed" && !(await sure({ title: "Usunąć ten kurs?", what: c.title, text: "Postęp w tym kursie też zniknie.", yes: "Usuń" }))) return; try { await api("DELETE", `/learn/${c.id}`); } catch (e) { toast(message(e)); } void load(); };
  const enterTeam = (t: Team) => { if (Object.hasOwn(LANGUAGES, t.course)) setOpen(openLanguage(t.course as Lang)); else void enter({ id: t.course }); };
  if (open) return <Path key={open.id} open={open} team={teams.find((t) => t.course === open.id)} onTeams={setTeams} stars={home?.stars[open.id] ?? {}} onBack={() => setOpen(null)} onChange={load} />;

  const streak = gentleStreak(home?.stats.days ?? [], today()), now = home?.stats.days.includes(today());
  const total = UNITS.reduce((n, u) => n + u.lessons.length, 0);
  // Najdalej zaczęty, ale nieskończony język.
  const resume = (Object.keys(LANGUAGES) as Lang[]).map((lang) => {
    const got = home?.stars[lang] ?? {}, unit = UNITS.find((u) => u.lessons.some((l) => !got[l.id]));
    return { lang, done: Object.keys(got).length, next: unit ? `${unit.title}: ${unit.lessons.find((l) => !got[l.id])!.title}` : "" };
  }).filter((r) => r.done && r.next).sort((x, y) => y.done - x.done)[0];
  return (
    <Page className="learn">
      <BackToMore />
      <section className="lagoon">
        <SeasonFx season={seasonOf(today())} count={10} />
        <div className="stars-fx" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ left: `${(i * 61 + 5) % 98}%`, top: `${(i * 37) % 92}%`, scale: `${0.6 + (i % 3) * 0.4}`, animationDelay: `${-i * 0.7}s` }} />)}</div>
        <Bubbles /><Sea />
        <header className="lagoon-top">
        <h1>Nauka</h1>
        <div className="learn-stats"><span title="Krople za skończone lekcje"><Droplets size={18} /> {home?.stats.xp ?? 0}<small> kropli</small></span><span data-kind="days" title="Dni nauki. Dzień przerwy niczego nie kasuje."><Waves size={18} /> {streak}<small> {streak === 1 ? "dzień" : "dni"}</small></span></div>
        </header>
        <div className="lagoon-play">
          <div className="floaty"><Pluska size={164} mood={building ? "think" : now ? "proud" : "happy"} /></div>
          <motion.p initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.25 }}>{building ? "Układam Twój kurs. Możesz spokojnie wyjść z aplikacji, nic się nie zgubi." : now ? "Dzisiejsza lekcja już za Tobą. Jeszcze jedna?" : streak ? "Dobrze Cię widzieć! Pięć minut i wracasz do swoich spraw." : "Miło Cię widzieć! Wybierz język i zaczynamy, jedna lekcja trwa około trzech minut."}</motion.p>
        </div>
        <ul className="week-drops" aria-label="Ostatnie siedem dni nauki">{Array.from({ length: 7 }, (_, i) => {
          const day = addDays(today(), i - 6), on = !!home?.stats.days.includes(day);
          return <motion.li key={day} data-on={on} data-today={i === 6} aria-label={`${pretty(day)}: ${on ? "była lekcja" : "bez lekcji"}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 13, delay: 0.3 + i * 0.05 }}><i><Droplet size={17} fill={on ? "currentColor" : "none"} /></i>{new Intl.DateTimeFormat("pl", { weekday: "short" }).format(new Date(`${day}T12:00`))}</motion.li>;
        })}</ul>
      </section>

      {resume && (
        <motion.button className="resume" style={{ "--c": LANGUAGES[resume.lang].color } as React.CSSProperties} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.98 }} onClick={() => setOpen(openLanguage(resume.lang))}>
          <Dial part={resume.done / total}>{resume.lang.toUpperCase()}</Dial><span><small>{LANGUAGES[resume.lang].name}, następna lekcja</small><b>{resume.next}</b></span><em><Play size={22} fill="currentColor" /></em>
        </motion.button>
      )}

      <div className="from-photo">
        <input ref={task} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) shrink(f).then(onTask, (x) => toast(message(x))); }} />
        <input ref={pages} type="file" multiple accept="image/*,application/pdf,.pdf,.txt,.md" hidden onChange={(e) => { const files = [...e.target.files ?? []]; e.target.value = ""; if (files.length) setForm({ files }); }} />
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => task.current?.click()}><Camera size={26} /><span><b>Zdjęcie zadania</b><small>Luna wytłumaczy je krok po kroku</small></span></motion.button>
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => pages.current?.click()}><FileUp size={26} /><span><b>Kurs z notatek</b><small>Ze zdjęć zeszytu albo PDF-a</small></span></motion.button>
      </div>

      {!!teams.length && <section><h2>Ze znajomymi</h2><div className="teams">{teams.map((t) => <TeamCard key={t.code} team={t} onTeams={setTeams} onEnter={() => enterTeam(t)} />)}</div></section>}

      {home?.exams.filter((x) => !home.courses.some((c) => c.exam === x.date)).map((x) => (
        <button key={x.title + x.date} className="exam-card" onClick={() => setForm({ topic: x.title, exam: x.date })}><CalendarCheck size={22} /><span><b>{x.title}</b> {pretty(x.date)}. Ułożyć plan nauki?</span><ChevronRight size={18} /></button>
      ))}

      {!!home?.courses.length && <section><h2>Twoje kursy</h2><ul className="courses"><AnimatePresence initial={false}>
        {home.courses.map((c) => (
          <motion.li key={c.id} layout data-status={c.status} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
            {c.status === "building" ? <Building c={c} /> : c.status === "failed"
              ? <><Pluska size={64} mood="sad" /><div className="flop"><h3>{c.title}</h3><p>{c.retry ? "Utknęłam w połowie, ale to, co gotowe, zostało zapisane." : c.error}</p>{c.retry && <><div className="mini-bar big" aria-hidden="true"><i style={{ width: `${Math.max(6, c.progress * 100)}%` }} /></div><motion.button className="primary" whileTap={{ scale: 0.95 }} onClick={() => void again(c)}><RotateCcw size={17} /> Dokończ kurs</motion.button></>}</div></>
              : <button className="course-go" onClick={() => void enter(c)}><Dial part={c.done / Math.max(1, c.total)}><Sparkles size={20} /></Dial><div><h3>{c.title}</h3><p>{c.done} z {c.total} lekcji, {left(c.expires)}{c.exam ? `, sprawdzian ${pretty(c.exam)}` : ""}</p></div><ChevronRight size={20} /></button>}
            <button className="icon" aria-label={`Usuń kurs: ${c.title}`} onClick={() => void remove(c)}><Trash2 size={17} /></button>
          </motion.li>
        ))}
      </AnimatePresence></ul></section>}

      <section><h2>Języki</h2>
        <div className="langs">
          {(Object.keys(LANGUAGES) as Lang[]).map((l, i) => {
            const done = Object.keys(home?.stars[l] ?? {}).length;
            return (
              <motion.button key={l} className="lang" style={{ "--c": LANGUAGES[l].color } as React.CSSProperties} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07, type: "spring", stiffness: 160, damping: 14 }} whileHover={{ y: -5 }} whileTap={{ scale: 0.96 }} onClick={() => setOpen(openLanguage(l))}>
                <motion.div className="level" initial={{ height: "0%" }} animate={{ height: `${34 + (done / total) * 62}%` }} transition={{ type: "spring", stiffness: 30, damping: 9, delay: 0.3 + i * 0.1 }}><Sea /></motion.div><b lang={l} aria-hidden="true">{HELLO[l]}</b><span>{LANGUAGES[l].name}</span><small>{done ? `${done} z ${total} lekcji` : "Zacznij od zera"}</small>
              </motion.button>
            );
          })}
        </div>
      </section>

      <button className="else" onClick={() => setForm({})}><Bubbles count={7} /><Sparkles size={30} /><span><b>Naucz się czegoś innego</b><small>Historia, gitara, biologia na jutro. Luna ułoży kurs na dowolny temat.</small></span></button>
      <AnimatePresence>{form && <NewCourse me={me} start={form} ready={home?.ready ?? true} onClose={() => setForm(null)} onMade={() => { setForm(null); void load(); }} />}</AnimatePresence>
      {joining && <JoinBox code={joining} onClose={() => { forgetInvite(); setJoining(null); }} onJoined={(t, code) => { forgetInvite(); setJoining(null); setTeams(t); void load(); toast("Jesteś w drużynie. Powodzenia!"); const mine = t.find((x) => x.code === code); if (mine) enterTeam(mine); }} />}
    </Page>
  );
}

const Dial = ({ part, children }: { part: number; children: React.ReactNode }) => (
  <span className="dial"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" /><motion.circle cx="30" cy="30" r="26" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.02, part) }} transition={{ type: "spring", stiffness: 40, damping: 12, delay: 0.3 }} /></svg>{children}</span>
);
/** Ozdoby przy szlaku: koralowiec, wodorost i muszla. */
const REEF = [
  <g key="a"><path d="M30 70V40M30 52L14 36V24M30 46L46 30V18M30 40V12" stroke="#ff8a78" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" /></g>,
  <g key="b"><path d="M22 70C10 54 30 44 20 26C16 18 20 10 24 6C30 20 40 30 32 46C30 56 36 62 32 70Z" fill="#35a58a" /><path d="M38 70C36 56 50 50 44 32C58 44 54 58 46 70Z" fill="#7fd6b0" /></g>,
  <g key="c"><path d="M31 66C10 62 4 40 12 28C20 18 42 18 50 28C58 40 52 62 31 66Z" fill="#ffc9a3" /><path d="M31 64L16 30M31 64L25 23M31 64L37 23M31 64L46 30" stroke="#e79a6e" strokeWidth="2.5" strokeLinecap="round" /></g>,
];

function Building({ c }: { c: CourseInfo }) {
  const toast = useToast(), [on, setOn] = useState<boolean>();
  useEffect(() => { isPushOn().then(setOn, () => setOn(false)); }, []);
  return (
    <><Pluska size={78} mood="think" /><div className="building"><h3>{c.title}</h3><p role="status" className="gen-line"><Gen /> {c.stage}…</p>
      <div className="mini-bar big" role="progressbar" aria-label="Postęp tworzenia kursu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(c.progress * 100)}><motion.i initial={false} animate={{ width: `${Math.max(6, c.progress * 100)}%` }} transition={{ duration: 1.2 }} /></div>
      <small>Zwykle trwa to od 2 do 5 minut. {on ? "Wyślę powiadomienie, gdy skończę." : "Możesz wyjść, kurs i tak powstanie."}</small>
      {on === false && pushReady && !needsInstall && <button className="quiet notify" onClick={() => void pushOn().then(() => setOn(true), (e) => toast(message(e)))}><BellRing size={16} /> Powiadom mnie, gdy będzie gotowy</button>}
      {on === false && needsInstall && <small>Na iPhonie powiadomienia działają po dodaniu Luny do ekranu początkowego.</small>}
    </div></>
  );
}

const IDEAS = ["Podstawy gry na gitarze", "Druga wojna światowa", "Jak działa czarna dziura", "Pierwsza pomoc", "Podstawy programowania w Pythonie", "Mitologia grecka"];
const PAGES_AT_ONCE = 6;
function NewCourse({ me, start, ready, onClose, onMade }: { me: Me; start: { topic?: string; exam?: string; files?: File[] }; ready: boolean; onClose: () => void; onMade: () => void }) {
  const toast = useToast();
  const [topic, setTopic] = useState(start.topic ?? ""), [level, setLevel] = useState<Level>(start.exam || start.files ? "some" : "start"), [goal, setGoal] = useState<"fun" | "exam">(start.exam ? "exam" : "fun"), [exam, setExam] = useState(start.exam ?? ""), [notes, setNotes] = useState(""), [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<{ at: number; of: number } | null>(null), [added, setAdded] = useState(0), pick = useRef<HTMLInputElement>(null), here = useRef(true);
  const take = async (files: File[]) => {
    const list = files.slice(0, PAGES_AT_ONCE);
    if (files.length > list.length) toast(`Na raz odczytam ${PAGES_AT_ONCE} plików. Resztę dodaj potem.`);
    for (const [i, f] of list.entries()) {
      setReading({ at: i + 1, of: list.length });
      try {
        const r = await readNotes(f);
        if (!here.current) return;
        setTopic((t) => t || r.topic); setAdded((n) => n + 1);
        setNotes((n) => { const all = n.trim() ? `${n.trim()}\n\n${r.text}` : r.text; if (all.length > NOTES_MAX) toast("Notatek jest dużo, więc zostawiam początek. Możesz je skrócić samodzielnie."); return all.slice(0, NOTES_MAX); });
      } catch (e) { if (!here.current) return; toast(message(e)); }
    }
    setReading(null);
  };
  const started = useRef(false);
  useEffect(() => { here.current = true; if (start.files && !started.current) { started.current = true; void take(start.files); } return () => { here.current = false; }; }, []);
  const make = async () => {
    setBusy(true);
    try { await api("POST", "/learn", { topic, level, notes, exam: goal === "exam" ? exam : null }); onMade(); }
    catch (e) { toast(message(e)); setBusy(false); }
  };
  return (
    <Modal title={start.files ? "Kurs z Twoich notatek" : "Naucz się czegoś innego"} onClose={onClose}>
      {!ready && <p className="notice">Luna-1.5 Learn nie jest jeszcze połączona. Kursy językowe działają bez niej.</p>}
      <form className="form" onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <label>Czego chcesz się nauczyć?<input autoFocus value={topic} maxLength={120} placeholder="np. fotosynteza" onChange={(e) => setTopic(e.target.value)} /></label>
        {!start.topic && !start.files && <div className="ideas">{IDEAS.map((i) => <button type="button" key={i} onClick={() => setTopic(i)}>{i}</button>)}</div>}
        <fieldset><legend>Ile już wiesz?</legend><Choice label="Poziom" options={Object.entries(LEVELS) as [Level, string][]} value={level} onChange={setLevel} /></fieldset>
        <fieldset><legend>Po co się uczysz?</legend><Choice label="Cel" options={[["fun", "Z ciekawości"], ["exam", "Mam sprawdzian"]]} value={goal} onChange={setGoal} /></fieldset>
        {goal === "exam" && <label>Kiedy masz sprawdzian?<input type="date" required min={today()} value={exam} onChange={(e) => setExam(e.target.value)} /></label>}
        <label>{added ? "Notatki, z których powstanie kurs" : goal === "exam" ? "Co będzie na sprawdzianie? (nieobowiązkowe)" : "Na czym Ci najbardziej zależy? (nieobowiązkowe)"}<textarea rows={added ? 8 : 3} maxLength={NOTES_MAX} value={notes} placeholder={goal === "exam" ? "Wpisz zagadnienia albo wklej notatki z lekcji" : "np. chcę zagrać jedną prostą piosenkę"} onChange={(e) => setNotes(e.target.value)} /></label>
        <div className="read-notes"><input ref={pick} type="file" multiple accept="image/*,application/pdf,.pdf,.txt,.md" hidden onChange={(e) => { const files = [...e.target.files ?? []]; e.target.value = ""; if (files.length) void take(files); }} />
          <button type="button" className="secondary" disabled={!!reading} onClick={() => pick.current?.click()}><FileUp size={18} /> {added ? "Dodaj kolejne strony" : "Dodaj zdjęcia lub PDF"}</button>
          <p role="status">{reading ? <><Pluska size={54} act="czyta" /> <Gen /> Czytam {reading.of > 1 ? `${reading.at}. z ${reading.of}` : "Twoje notatki"}…</> : added ? "Sprawdź, czy wszystko się zgadza, i popraw, co trzeba." : ""}</p></div>
        <small className="muted">Kurs układa Luna-1.5 Learn. Dostaje tylko to, co jest w tym formularzu{me.minor ? " i informację, że masz mniej niż 18 lat" : ""}, bez Twojego imienia i rozmów. Zdjęcia i długie pliki odczytuje najpierw Luna 3.5 i nigdzie ich nie zapisujemy. Nie dodawaj danych osobowych. Luna może się mylić, a kurs znika po {KEEP_DAYS} dniach.</small>
        <button className="primary big" disabled={busy || !!reading || !ready || topic.trim().length < 2 || (goal === "exam" && !exam)}>{busy ? <Gen /> : <Sparkles size={18} />} {busy ? "Zaczynam…" : "Ułóż mój kurs"}</button>
      </form>
    </Modal>
  );
}

function Path({ open, stars: saved, onBack, onChange, team, onTeams }: { open: Open; team?: Team; onTeams: (t: Team[]) => void; stars: Record<string, number>; onBack: () => void; onChange: () => Promise<void> }) {
  const toast = useToast(), [inviting, setInviting] = useState(false);
  const [stars, setStars] = useState(saved), [lesson, setLesson] = useState<{ id: string; title: string; items: Exercise[] } | null>(null), [cards, setCards] = useState<PathUnit | null>(null), [read, setRead] = useState<PathUnit | null>(null), [mock, setMock] = useState<Exercise[] | null>(null);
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
      <header className="path-top"><button className="icon" aria-label="Wróć do Nauki" onClick={onBack}><ArrowLeft size={22} /></button><h1>{open.title}</h1><span className="muted">{Object.keys(stars).length} z {all.length}</span><button className="secondary invite" onClick={() => setInviting(true)}><UserPlus size={17} /> Zaproś</button></header>
      {inviting && <InviteBox course={open.id} title={open.title} team={team} onTeams={onTeams} onClose={() => setInviting(false)} />}
      {next < 0 && <PluskaSays mood="proud">{open.exam ? "Cały materiał za Tobą. Powodzenia na sprawdzianie!" : "Cały kurs za Tobą! Możesz wracać do lekcji po trzy gwiazdki."}</PluskaSays>}
      {open.units.map((u, n) => {
        const from = open.units.slice(0, n).reduce((k, x) => k + x.lessons.length, 0), xs = u.lessons.map((_, k) => SIDE[(from + k) % SIDE.length]);
        // Woda dopływa do bieżącej lekcji.
        const reach = next < 0 ? xs.length : Math.max(0, Math.min(xs.length, next - from + 1));
        return (
        <section key={u.title} className="path-unit" style={{ "--c": COLORS[n % COLORS.length] } as React.CSSProperties}>
          <div className="unit-head"><Sea /><div><small>Dział {n + 1}{u.day ? `, plan na ${pretty(u.day)}` : ""}</small><h2>{u.title}</h2></div>
            <div>{u.explain && <button onClick={() => setRead(u)}><BookOpen size={18} /> Wyjaśnienie</button>}<button onClick={() => setCards(u)}><Layers size={18} /> Fiszki</button></div></div>
          <ol className="path">
            <svg className="trail" viewBox={`-150 0 300 ${xs.length * STEP}`} height={xs.length * STEP} aria-hidden="true"><path className="bed" d={trail(xs)} />{reach > 1 && <><motion.path key={reach} className="water" d={trail(xs.slice(0, reach))} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: "easeInOut", delay: 0.2 }} /><path className="flow" d={trail(xs.slice(0, reach))} /></>}</svg>
            {u.lessons.map((l) => {
              step++;
              const i = step, now = i === next, locked = next >= 0 && i > next, got = stars[l.id] ?? 0;
              return (
                <li key={l.id} data-side={SIDE[i % SIDE.length] > 0 ? "right" : "left"} style={{ "--x": `${SIDE[i % SIDE.length]}px` } as React.CSSProperties}>
                  {now && <motion.span className="start-tag" animate={{ y: [0, -6, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>Start</motion.span>}
                  <motion.button className="node" data-state={got ? "done" : now ? "now" : "locked"} disabled={locked} aria-label={`Lekcja ${i + 1}: ${l.title}${locked ? ", zablokowana" : got ? `, gwiazdki: ${got} z 3` : ""}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16, delay: Math.min(i, 8) * 0.05 }} whileTap={{ y: 5 }} onClick={() => setLesson({ ...l, items: open.items(l.id) })}>
                    {locked ? <Lock size={24} /> : got ? <Check size={34} strokeWidth={3.4} /> : <Star size={32} fill="currentColor" />}
                  </motion.button>
                  <span className="node-name">{l.title}</span>
                  <span className="node-stars" aria-hidden="true">{[1, 2, 3].map((s) => <Star key={s} size={13} fill="currentColor" data-on={s <= got} />)}</span>
                  {now && <Pluska size={92} className="path-pluska" />}
                  {!now && i % 2 === 1 && <svg className="reef" viewBox="0 0 60 70" aria-hidden="true">{REEF[((i - 1) / 2) % 3]}</svg>}
                </li>
              );
            })}
          </ol>
        </section>
        );
      })}
      <motion.button className="mock" whileTap={{ scale: 0.97 }} onClick={() => setMock(mockTest(open.units.map((u) => ({ lessons: u.lessons.map((l) => ({ ...l, items: open.items(l.id) })) }))))}><ClipboardCheck size={28} /><span><b>Próbny sprawdzian</b><small>12 pytań z całego kursu, wynik na końcu</small></span><ChevronRight size={20} /></motion.button>
      {mock && <LessonPlayer exam title="Próbny sprawdzian" items={mock} onClose={() => setMock(null)} onDone={async () => null} />}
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
