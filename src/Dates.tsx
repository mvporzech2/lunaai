import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Cake, CalendarHeart, Gift, Plus, Trash2 } from "lucide-react";
import { diffDays } from "../shared/cycle.ts";
import { DATE_KINDS, dateTitle, daysIn, inDays, nextDate, type DateKind, type ImportantDate } from "../shared/life.ts";
import type { Person } from "../shared/types.ts";
import { api, message, today as localToday } from "./api.ts";
import { fetchNotes, keepNotes, keptNotes } from "./notes.ts";
import { Choice, Modal, useToast, Waiting } from "./ui.tsx";
import { sure } from "./Ask.tsx";

const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];

export function ImportantDates({ who, people, version, ask }: { who: string; people: Person[]; version: number; ask: (text: string) => void }) {
  const toast = useToast(), today = localToday();
  const [dates, setDates] = useState(() => keptNotes(who).dates);
  const change = (all: ImportantDate[]) => { keepNotes(who, "dates", all); setDates(all); };
  const [adding, setAdding] = useState(false);
  const seen = useRef(version);
  useEffect(() => {
    let on = true;
    fetchNotes(who, "dates", seen.current === version).then((d) => { if (on) setDates(keptNotes(who).dates ?? d); }, (e) => { if (on) { setDates((now) => now ?? []); toast(message(e)); } });
    seen.current = version;
    return () => { on = false; };
  }, [who, version, toast]);
  const remove = async (id: string) => { try { change(await api<ImportantDate[]>("DELETE", `/dates/${id}`)); } catch (e) { toast(message(e)); } };
  const soon = (dates ?? []).map((d) => ({ d, n: diffDays(nextDate(d, today), today) })).sort((a, b) => a.n - b.n);
  return (
    <section>
      <header className="title-row"><h2>Ważne daty</h2><button className="secondary" onClick={() => setAdding(true)}><Plus size={17} /> Dodaj</button></header>
      {!dates ? <Waiting rows={1} /> : !dates.length ? <p className="muted">Napisz mi, kiedy ktoś bliski ma urodziny, albo dodaj datę tutaj. Przypomnę o niej wcześniej.</p> : (
        <ul className="dates">{soon.map(({ d, n }) => {
          const on = nextDate(d, today), turns = d.year ? Number(on.slice(0, 4)) - d.year : 0;
          return (
            <motion.li key={d.id} layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} data-soon={n <= 7}>
              <span className="date-icon">{d.kind === "birthday" ? <Cake size={20} /> : <CalendarHeart size={20} />}</span>
              <div><b>{dateTitle(d)}</b><span>{d.day} {MONTHS[d.month - 1]}, {inDays(n)}{turns > 0 && ` (${turns}.)`}</span></div>
              {!!d.who && d.kind !== "other" && <button className="icon" aria-label={`Pomysł na prezent: ${dateTitle(d)}`} title="Pomysł na prezent"
                onClick={() => ask(`Podsuń mi kilka pomysłów na prezent (${dateTitle(d)}) na podstawie tego, co już wiesz.`)}><Gift size={18} /></button>}
              <button className="icon" aria-label={`Usuń: ${dateTitle(d)}`} onClick={async () => { if (await sure({ title: "Usunąć tę datę?", what: dateTitle(d), yes: "Usuń" })) void remove(d.id); }}><Trash2 size={16} /></button>
            </motion.li>
          );
        })}</ul>
      )}
      {adding && <AddDate people={people} onClose={() => setAdding(false)} onSaved={(all) => { change(all); setAdding(false); }} />}
    </section>
  );
}

function AddDate({ people, onClose, onSaved }: { people: Person[]; onClose: () => void; onSaved: (d: ImportantDate[]) => void }) {
  const [kind, setKind] = useState<DateKind>("birthday");
  const [who, setWho] = useState("");
  const [day, setDay] = useState(""), [month, setMonth] = useState(1), [year, setYear] = useState("");
  const [error, setError] = useState("");
  const named = kind === "birthday" || kind === "nameday";
  const save = async () => {
    const d = Number(day), y = year ? Number(year) : null;
    if (!who.trim()) return setError(named ? "Wpisz, czyje to święto." : "Wpisz, co to za dzień.");
    if (!d || d > daysIn(month)) return setError("Nie ma takiego dnia w tym miesiącu.");
    if (y != null && (y < 1900 || y > 2100)) return setError("Sprawdź rok.");
    try { onSaved(await api<ImportantDate[]>("POST", "/dates", { kind, who, day: d, month, year: y })); } catch (e) { setError(message(e)); }
  };
  return (
    <Modal title="Nowa ważna data" onClose={onClose}>
      <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Choice label="Rodzaj daty" value={kind} onChange={setKind} options={Object.entries(DATE_KINDS) as [DateKind, string][]} />
        <label>{named ? "Kto" : "Z kim lub jaka okazja"}<input list="people" value={who} maxLength={60} onChange={(e) => setWho(e.target.value)} /></label>
        <datalist id="people">{people.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        <div className="date-fields">
          <label>Dzień<input inputMode="numeric" maxLength={2} value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, ""))} /></label>
          <label>Miesiąc<select value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
          <label>Rok (opcjonalnie)<input inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Zapisz datę</button>
      </form>
    </Modal>
  );
}
