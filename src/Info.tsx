import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, ChevronDown, Palette, Pencil, Trash2 } from "lucide-react";
import { CATEGORIES, RELATIONSHIPS, type Category, type Fact, type Me, type Person, type Summary } from "../shared/types.ts";
import { api, message } from "./api.ts";
import { Avatar, LookEditor } from "./Avatar.tsx";
import { forgetFaces, loadFace, type FaceModel } from "./faceStore.ts";
import { fetchNotes, keptNotes } from "./notes.ts";
import { ImportantDates } from "./Dates.tsx";
import { Page, useToast, Waiting } from "./ui.tsx";
import { BackToMore } from "./More.tsx";
import type { Look } from "../shared/look.ts";
import { sure } from "./Ask.tsx";

const PhotoModel = lazy(() => import("./PhotoModel.tsx").then((m) => ({ default: m.PhotoModel })));

export function InfoPage({ me, setMe, version, mood, ask }: { me: Me; setMe: (m: Me) => void; version: number; mood: number | null; ask: (t: string) => void }) {
  const toast = useToast();
  const [styling, setStyling] = useState(false);
  const [face, setFace] = useState<FaceModel | null>(null), [shooting, setShooting] = useState(false);
  useEffect(() => { loadFace(me.email).then(setFace, () => {}); }, [me.email]);
  // Znane notatki widać od razu, a świeże dociągają się w tle.
  const [data, setData] = useState(() => keptNotes(me.email).summary);
  const load = useCallback((shared = false) => fetchNotes(me.email, "summary", shared).then((d: Summary) => { setData(keptNotes(me.email).summary ?? d); setFailed(false); }, (e) => { setFailed(true); toast(message(e)); }), [me.email, toast]);
  const [failed, setFailed] = useState(false), seen = useRef(version);
  // Przy wejściu wystarczy pobieranie zaczęte w zakładce Inne; po nowej wiadomości potrzebne jest świeże.
  useEffect(() => { void load(seen.current === version); seen.current = version; }, [load, version]);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); await load(); } catch (e) { toast(message(e)); } };

  const restyle = async (change: Look) => {
    // Postać zmienia się od razu, a serwer dogania w tle.
    setMe({ ...me, look: { ...me.look, ...change } });
    try { await api("PATCH", "/look", change); } catch (e) { setMe(me); toast(message(e)); }
  };

  const groups = data ? (Object.keys(CATEGORIES) as Category[]).map((c) => [c, data.facts.filter((f) => f.category === c)] as const).filter(([, f]) => f.length) : [];
  const years = me.age ?? 0;
  const unit = years === 1 ? "rok" : years % 10 >= 2 && years % 10 <= 4 && (years % 100 < 12 || years % 100 > 14) ? "lata" : "lat";
  return (
    <Page className="info">
      <BackToMore />
      <aside className="look">
        <Avatar look={me.look} gender={me.gender} height={me.height ?? 168} age={me.age ?? 25} mood={mood} model={face} />
        <AnimatePresence initial={false}>
          {styling && <motion.div className="look-panel" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}><LookEditor wardrobe look={me.look} gender={me.gender} onChange={(c) => void restyle(c)} /></motion.div>}
        </AnimatePresence>
        <p className="muted">Napisz Lunie, jak wyglądasz, np. „mam czarne włosy”, a postać się zmieni.</p>
        <div className="set-actions">
          <button className="secondary" aria-expanded={styling} onClick={() => setStyling(!styling)}><Palette size={17} /> {styling ? "Gotowe" : "Zmień wygląd"}</button>
          <button className="secondary" onClick={() => setShooting(true)}><Camera size={17} /> {face ? "Nowe zdjęcie" : "Model ze zdjęcia"}</button>
        </div>
        {face && <button className="danger-link" onClick={async () => { if (await sure({ title: "Usunąć model ze zdjęcia?", text: "Wróci zwykła postać.", yes: "Usuń" })) void forgetFaces().then(() => setFace(null), (e) => toast(message(e))); }}><Trash2 size={15} /> Usuń model ze zdjęcia</button>}
        {shooting && <Suspense><PhotoModel me={me} onClose={() => setShooting(false)} onDone={(f, look) => { setFace(f); setShooting(false); void restyle(look); }} /></Suspense>}
      </aside>
      <div className="info-main">
      <header className="about">
        <h1>{me.name}</h1>
        <dl>
          <div><dt>Wiek</dt><dd>{me.age} {unit}</dd></div>
          <div><dt>Wzrost</dt><dd>{me.height} cm</dd></div>
          <div><dt>Status</dt><dd>{me.relationship && RELATIONSHIPS[me.relationship]}</dd></div>
        </dl>
      </header>

      {!data && (failed ? <div className="blank"><p>Nie udało się wczytać notatek.</p><button className="secondary" onClick={() => { setFailed(false); void load(); }}>Spróbuj ponownie</button></div> : <Waiting rows={3} />)}
      {data && !data.facts.length && !data.people.length && (
        <div className="blank"><h2>Tu pojawią się Twoje notatki</h2><p>Opowiedz mi o sobie albo o kimś bliskim. Najważniejsze rzeczy zapiszę tutaj.</p><a className="primary" href="#rozmowa">Zacznij rozmowę</a></div>
      )}

      {!!data?.people.length && (
        <section>
          <h2>Bliskie osoby</h2>
          <div className="people">{data.people.map((p, i) => <PersonCard key={p.id} person={p} index={i} act={act} />)}</div>
        </section>
      )}
      <ImportantDates who={me.email} people={data?.people ?? []} version={version} ask={ask} />
      {!!groups.length && (
        <section>
          <h2>O mnie</h2>
          <div className="groups">
            {groups.map(([c, facts], i) => (
              <motion.article key={c} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 150, damping: 22, delay: i * 0.05 }}>
                <h3>{CATEGORIES[c]}</h3><Facts facts={facts} act={act} />
              </motion.article>
            ))}
          </div>
        </section>
      )}
      </div>
    </Page>
  );
}
type Act = (fn: () => Promise<unknown>) => Promise<void>;

function PersonCard({ person: p, index, act }: { person: Person; index: number; act: Act }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.article className="person" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 150, damping: 22, delay: index * 0.05 }}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" data-tone={index % 4} aria-hidden="true">{p.name.slice(0, 1).toLocaleUpperCase("pl")}</span>
        <span className="who"><b>{p.name}</b><span>{p.relation}</span></span>
        <motion.span animate={{ rotate: open ? 180 : 0 }}><ChevronDown size={20} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="person-body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 170, damping: 26 }}>
            <div>
              {p.summary && <p>{p.summary}</p>}
              {p.facts.length ? <Facts facts={p.facts} act={act} /> : <p className="muted">Nie mam jeszcze szczegółów. Opowiedz mi więcej w rozmowie.</p>}
              <button className="danger-link" onClick={async () => { if (await sure({ title: "Usunąć tę osobę?", what: p.name, text: "Znikną wszystkie notatki o tej osobie.", yes: "Usuń" })) void act(() => api("DELETE", `/people/${p.id}`)); }}><Trash2 size={15} /> Usuń osobę</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function Facts({ facts, act }: { facts: Fact[]; act: Act }) {
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const save = async () => { if (editing?.value.trim()) { await act(() => api("PATCH", `/facts/${editing.id}`, { value: editing.value })); setEditing(null); } };
  return (
    <ul className="facts">
      <AnimatePresence initial={false}>
        {facts.map((f) => (
          <motion.li key={f.id} layout="position" exit={{ opacity: 0, x: 20 }}>
            {editing?.id === f.id ? (
              <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <label>{f.label}<input autoFocus value={editing.value} maxLength={400} onChange={(e) => setEditing({ id: f.id, value: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} /></label>
                <button className="primary small">Zapisz</button>
              </form>
            ) : (
              <>
                <div><span>{f.label}</span><b>{f.value}</b></div>
                <button className="icon" aria-label={`Popraw: ${f.label}`} onClick={() => setEditing({ id: f.id, value: f.value })}><Pencil size={15} /></button>
                <button className="icon" aria-label={`Usuń: ${f.label}`} onClick={() => void act(() => api("DELETE", `/facts/${f.id}`))}><Trash2 size={15} /></button>
              </>
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
