import { useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { addDays, analyze, diffDays, type Period } from "../shared/cycle.ts";
import { LOG_GROUPS, tagLabel, type DayLog, type LogGroup } from "../shared/log.ts";
import { today as localToday } from "./api.ts";
import { Choice, Modal } from "./ui.tsx";

const date = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d));
const days = (n: number) => `${n} ${n === 1 ? "dzień" : "dni"}`;
type Range = "3" | "6" | "12";
type Data = { periods: Period[]; logs: DayLog[] };

/** Raport powstaje w przeglądarce i przez okno drukowania zapisuje się jako PDF. Nic nie jest nigdzie wysyłane. */
export function ReportModal({ me, data, onClose }: { me: Me; data: Data; onClose: () => void }) {
  const [range, setRange] = useState<Range>("6");
  const [notes, setNotes] = useState(false), [sex, setSex] = useState(false);
  const today = localToday(), from = addDays(today, -Math.round(Number(range) * 30.44));
  const hasSex = data.logs.some((l) => l.tags.sex?.length);
  return (
    <Modal title="Raport dla lekarza" onClose={onClose}>
      <p>Cykle i objawy w jednym miejscu, gotowe na wizytę u ginekologa.</p>
      <div className="field"><span>Zakres</span><Choice label="Zakres raportu" value={range} onChange={setRange} options={[["3", "3 miesiące"], ["6", "6 miesięcy"], ["12", "Rok"]]} /></div>
      <label className="check"><input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} /><span>Dołącz moje notatki</span></label>
      {hasSex && !me.minor && <label className="check"><input type="checkbox" checked={sex} onChange={(e) => setSex(e.target.checked)} /><span>Dołącz wpisy o współżyciu</span></label>}
      <p className="muted">W oknie drukowania wybierz „Zapisz jako PDF” albo swoją drukarkę.</p>
      <div className="modal-actions"><button className="primary coral" onClick={() => window.print()}><Printer size={18} /> Zapisz PDF lub drukuj</button></div>
      {createPortal(<Report me={me} {...data} from={from} today={today} notes={notes} sex={sex && !me.minor} />, document.body)}
    </Modal>
  );
}

function Report({ me, periods, logs, from, today, notes, sex }: Data & { me: Me; from: string; today: string; notes: boolean; sex: boolean }) {
  const a = analyze(periods, today);
  const mine = periods.filter((p) => p.start >= from), entries = logs.filter((l) => l.date >= from);
  const lengths = a.cycleLengths.filter((c) => c.start >= from);
  const usual = lengths.map((c) => c.length).filter((n) => n <= 90);
  const groups = (Object.keys(LOG_GROUPS) as LogGroup[]).filter((g) => g !== "activity" && (g !== "sex" || sex));
  const count = (g: LogGroup) => {
    const m = new Map<string, number>();
    for (const l of entries) for (const k of l.tags[g] ?? []) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].sort((x, y) => y[1] - x[1]);
  };
  const heavy = entries.filter((l) => l.tags.flow?.includes("heavy")).length;
  const measures = entries.flatMap((l) => {
    const parts = [l.temperature != null && `${l.temperature} °C`, !me.minor && l.weight != null && `${l.weight} kg`].filter(Boolean);
    return parts.length ? [`${date(l.date)}: ${parts.join(", ").replaceAll(".", ",")}`] : [];
  });
  return (
    <article className="report">
      <header><h1>Raport cyklu miesiączkowego</h1><p>{me.name}, wiek: {me.age}, wzrost: {me.height} cm. Zakres: {date(from)} – {date(today)}.</p></header>
      <table><tbody>
        <tr><th>Pierwszy dzień ostatniej miesiączki</th><td>{a.current ? date(a.current.start) : "brak danych"}</td></tr>
        <tr><th>Średnia długość cyklu</th><td>{usual.length ? days(Math.round(usual.reduce((x, y) => x + y, 0) / usual.length)) : "za mało danych"}</td></tr>
        <tr><th>Najkrótszy i najdłuższy cykl</th><td>{usual.length ? `${Math.min(...usual)} i ${days(Math.max(...usual))}` : "za mało danych"}</td></tr>
        <tr><th>Dni z obfitym krwawieniem</th><td>{heavy || "nie zapisano"}</td></tr>
      </tbody></table>
      <h2>Miesiączki</h2>
      {mine.length ? <table><thead><tr><th>Początek</th><th>Koniec</th><th>Krwawienie</th><th>Długość cyklu</th></tr></thead><tbody>
        {mine.map((p) => { const c = lengths.find((x) => x.start === p.start); return <tr key={p.id}><td>{date(p.start)}</td><td>{p.end ? date(p.end) : "nie zapisano"}</td><td>{p.end ? days(diffDays(p.end, p.start) + 1) : ""}</td><td>{c ? days(c.length) : "trwa"}</td></tr>; })}
      </tbody></table> : <p>Brak zapisanych miesiączek w tym zakresie.</p>}
      <h2>Objawy i samopoczucie</h2>
      {entries.length ? <table><tbody>{groups.map((g) => { const c = count(g); return !!c.length && <tr key={g}><th>{LOG_GROUPS[g].label}</th><td>{c.map(([k, n]) => `${tagLabel(g, k)} (${n}×)`).join(", ")}</td></tr>; })}</tbody></table> : <p>Brak wpisów w tym zakresie.</p>}
      {!!measures.length && <><h2>Pomiary</h2><p>{measures.join("; ")}</p></>}
      {notes && entries.some((l) => l.note) && <><h2>Notatki</h2><ul>{entries.filter((l) => l.note).map((l) => <li key={l.date}><b>{date(l.date)}:</b> {l.note}</li>)}</ul></>}
      <footer>Raport powstał w aplikacji Luna z wpisów użytkowniczki. Nie jest dokumentacją medyczną ani diagnozą.</footer>
    </article>
  );
}
