// „Rok z Luną”: ruchome plansze z podsumowaniem roku. Do udostępnienia jest tylko ostatnia, bez nastroju, celów z nazwy i treści rozmów.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Share2, X } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { MOODS } from "../shared/life.ts";
import { dropsWord } from "../shared/wardrobe.ts";
import type { YearStory } from "../shared/year.ts";
import type { ActId } from "./acts.ts";
import { api, message } from "./api.ts";
import { Pluska } from "./Pluska.tsx";
import { Gen, useToast } from "./ui.tsx";

const month = (n: number) => new Intl.DateTimeFormat("pl", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, n - 1, 1)));
const many = (n: number, one: string, few: string, lots: string) => { const d = n % 10, h = n % 100; return n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : lots; };
const days = (n: number) => (n === 1 ? "dzień" : "dni");
const PART = { rano: "Najczęściej piszesz rano, zanim dzień się rozpędzi.", "w ciągu dnia": "Najczęściej zaglądasz tu w ciągu dnia.", wieczorem: "Najchętniej rozmawiasz wieczorem.", nocą: "Najwięcej rozmów mamy za sobą nocą." } as const;
type Board = { tone: number; act: ActId; top: string; big?: number | string; text?: string; extra?: React.ReactNode };

function boards(y: YearStory, me: Me): Board[] {
  const m = y.mood, out: Board[] = [{ tone: 0, act: "macha", top: `Cześć, ${me.name}!`, big: y.year, text: "Zobacz, jaki był Twój rok z Luną." }];
  if (y.messages) out.push({ tone: 1, act: "gestykuluje", top: "Rozmawialiśmy przez", big: y.days, text: `${days(y.days)}. To ${y.messages} ${many(y.messages, "wiadomość", "wiadomości", "wiadomości")} od Ciebie. ${y.part ? PART[y.part] : ""}` });
  if (y.row > 2) out.push({ tone: 2, act: "taniec", top: "Najdłuższa seria", big: y.row, text: "dni rozmów pod rząd." });
  if (m) out.push({ tone: 3, act: m.often >= 4 ? "sluchawki" : "przytula", top: "Najczęstszy nastrój", big: MOODS[m.often - 1], text: `${m.count} ${many(m.count, "zapisany dzień", "zapisane dni", "zapisanych dni")}.${m.helps ? ` Lepiej było w dniach, w których pojawiało się: ${m.helps.toLowerCase()}.` : ""}`,
    extra: <div className="year-moods" role="img" aria-label="Średni nastrój w kolejnych miesiącach">{m.months.map((v, i) => <span key={i}><motion.i initial={{ height: 6 }} animate={{ height: v ? v * 22 : 6 }} transition={{ type: "spring", stiffness: 90, damping: 12, delay: 0.3 + i * 0.05 }} data-none={!v} />{month(i + 1).slice(0, 1).toUpperCase()}</span>)}</div> });
  if (m?.best) out.push({ tone: 4, act: "serca", top: "Najlepszy miesiąc", big: month(m.best.month), text: "Wtedy zdarzało się najwięcej dobrych dni." });
  if (y.goals) out.push({ tone: 1, act: "puchar", top: "Cele", big: y.goals.days, text: `${many(y.goals.days, "odhaczony dzień", "odhaczone dni", "odhaczonych dni")}. Najwięcej razy: ${y.goals.top}.` });
  if (y.learn) out.push({ tone: 2, act: "czyta", top: "Nauka", big: y.learn.lessons, text: `${many(y.learn.lessons, "skończona lekcja", "skończone lekcje", "skończonych lekcji")} i ${y.learn.drops} ${dropsWord(y.learn.drops)}.` });
  if (y.letters || y.favorites) out.push({ tone: 3, act: "rysuje", top: "Na później", big: y.letters + y.favorites, text: `${y.letters} ${many(y.letters, "list", "listy", "listów")} do siebie i ${y.favorites} ${many(y.favorites, "ulubiona wiadomość", "ulubione wiadomości", "ulubionych wiadomości")}.` });
  return out;
}
/** Liczby na obrazek do udostępnienia. Nic, co zdradza nastrój, cele albo treść rozmów. */
const facts = (y: YearStory): [number, string][] => ([[y.days, `${days(y.days)} rozmów`], [y.row, `${days(y.row)} pod rząd`], [y.goals?.days ?? 0, `${days(y.goals?.days ?? 0)} z celem`], [y.learn?.lessons ?? 0, many(y.learn?.lessons ?? 0, "lekcja", "lekcje", "lekcji")]] as [number, string][]).filter(([n]) => n > 0);

/** Rysunek Pluski jako obraz: zmienne CSS trzeba wpisać na stałe, bo obraz ich nie zna. */
async function pluskaPicture(svg: SVGSVGElement) {
  const css = getComputedStyle(svg), copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("width", "620"); copy.setAttribute("height", "620");
  let code = new XMLSerializer().serializeToString(copy);
  // Obrazek nie zna kolorów ze strony, więc wpisujemy je na stałe, od najgłębszych. Zapas po przecinku też bywa zmienną.
  for (let i = 0; i < 4; i++) code = code.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, v: string, spare = "") => css.getPropertyValue(v).trim() || spare);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(code)}`;
  await img.decode();
  return img;
}
async function picture(y: YearStory, svg: SVGSVGElement): Promise<File> {
  const c = document.createElement("canvas"), W = (c.width = 1080), H = (c.height = 1920), x = c.getContext("2d")!;
  await document.fonts.load('700 100px "Unbounded Variable"'); await document.fonts.load('500 40px "Onest Variable"');
  const g = x.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, "#43357f"); g.addColorStop(0.45, "#8a5fa8"); g.addColorStop(0.78, "#e79aa0"); g.addColorStop(1, "#ffc9a3");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "#ffffffb0"; for (let i = 0; i < 46; i++) { x.beginPath(); x.arc((i * 397) % W, (i * 211) % 900, 2 + (i % 3) * 1.6, 0, 7); x.fill(); }
  x.textAlign = "center"; x.fillStyle = "#fff";
  x.font = '600 52px "Unbounded Variable"'; x.fillText("Mój rok z Luną", W / 2, 190);
  x.font = '700 210px "Unbounded Variable"'; x.fillText(String(y.year), W / 2, 410);
  x.drawImage(await pluskaPicture(svg), W / 2 - 310, 470, 620, 620);
  const list = facts(y), rows = Math.ceil(list.length / 2);
  list.forEach(([n, label], i) => {
    const alone = i === list.length - 1 && list.length % 2, bx = alone ? 70 : 70 + (i % 2) * 480, by = 1150 + Math.floor(i / 2) * 270, bw = alone ? 940 : 460;
    x.fillStyle = "#2a1f5c99"; x.beginPath(); x.roundRect(bx, by, bw, 240, 44); x.fill();
    x.fillStyle = "#fff"; x.font = '700 96px "Unbounded Variable"'; x.fillText(String(n), bx + bw / 2, by + 125);
    x.font = '500 38px "Onest Variable"'; x.fillText(label, bx + bw / 2, by + 190);
  });
  x.fillStyle = "#2a1f5c"; x.font = '600 44px "Onest Variable"'; x.fillText("lunaapp.pl", W / 2, Math.max(1150 + rows * 270 + 90, 1800));
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Nie udało się zapisać obrazka."))), "image/png"));
  return new File([blob], `rok-z-luna-${y.year}.png`, { type: "image/png" });
}

/** Liczba, która dolicza do celu. */
function Count({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => { const start = performance.now(); let f = 0; const step = (t: number) => { const k = Math.min(1, (t - start) / 1100); setN(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) f = requestAnimationFrame(step); }; f = requestAnimationFrame(step); return () => cancelAnimationFrame(f); }, [to]);
  return <>{n}</>;
}

export function YearPage({ me }: { me: Me }) {
  const toast = useToast(), [y, setY] = useState<YearStory>(), [bad, setBad] = useState(""), [at, setAt] = useState(0), last = useRef<HTMLDivElement>(null), [busy, setBusy] = useState(false);
  useEffect(() => { api<YearStory>("GET", "/year").then(setY, (e) => setBad(message(e))); }, []);
  const list = y ? boards(y, me) : [], end = at >= list.length;
  const move = useCallback((by: number) => setAt((a) => Math.max(0, Math.min(list.length, a + by))), [list.length]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "ArrowRight") move(1); else if (e.key === "ArrowLeft") move(-1); else if (e.key === "Escape") location.hash = "inne"; }; addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, [move]);
  const share = async (save: boolean) => {
    setBusy(true);
    try {
      const file = await picture(y!, last.current!.querySelector("svg")!);
      if (!save && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Mój rok z Luną" });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); }
    } catch (e) { if ((e as Error).name !== "AbortError") toast(message(e)); }
    setBusy(false);
  };
  const b = list[at];
  return (
    <motion.main className="year" data-tone={end ? 0 : b?.tone ?? 0} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <a className="icon year-x" href="#inne" aria-label="Zamknij"><X size={22} /></a>
      {bad ? <div className="year-board"><Pluska size={170} act="spi" /><h1>Jeszcze chwila</h1><p>{bad}</p></div> : !y ? <div className="year-board"><Gen size={96} /></div> : <>
        <div className="year-steps" aria-hidden="true">{[...list, null].map((_, i) => <i key={i} data-on={i <= at} />)}</div>
        <AnimatePresence mode="wait">
          {!end ? (
            <motion.section key={at} className="year-board" aria-live="polite" initial={{ opacity: 0, x: 80, rotate: 2 }} animate={{ opacity: 1, x: 0, rotate: 0 }} exit={{ opacity: 0, x: -80, transition: { duration: 0.16 } }} transition={{ type: "spring", stiffness: 170, damping: 20 }}>
              <p className="year-top">{b.top}</p>
              <h1 data-word={typeof b.big === "string"}>{typeof b.big === "number" && at ? <Count to={b.big} /> : b.big}</h1>
              {b.text && <p>{b.text}</p>}{b.extra}
              <Pluska size={210} act={b.act} />
            </motion.section>
          ) : (
            <motion.section key="end" className="year-board" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="year-card" ref={last}><p>Mój rok z Luną</p><h1>{y.year}</h1><Pluska size={150} act="konfetti" /><ul>{facts(y).map(([n, l]) => <li key={l}><b>{n}</b>{l}</li>)}</ul></div>
              <div className="year-go"><button className="primary big" disabled={busy} onClick={() => void share(false)}><Share2 size={18} /> Udostępnij</button><button className="secondary big" disabled={busy} onClick={() => void share(true)}><Download size={18} /> Zapisz</button></div>
              <small>Na obrazku nie ma nastroju, nazw celów ani treści rozmów.</small>
            </motion.section>
          )}
        </AnimatePresence>
        {at > 0 && <button className="year-side back" aria-label="Poprzednia plansza" onClick={() => move(-1)} />}
        {!end && <button className="year-side" aria-label="Następna plansza" onClick={() => move(1)} />}
      </>}
    </motion.main>
  );
}
