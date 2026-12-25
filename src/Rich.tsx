// Odpowiedź Luny: zwykły tekst oraz bloki, które można klikać. Używają jej rozmowa i Ulubione.
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ListChecks, Scale, X } from "lucide-react";
import Markdown from "react-markdown";
import { BLOCKS, pieces, type Block } from "../shared/blocks.ts";
import { feel } from "./feel.ts";
import { soundRight, soundWrong } from "./sound.ts";
import "./rich.css";

type Of<K extends Block["kind"]> = Extract<Block, { kind: K }>;
type Part<K extends Block["kind"]> = { b: Of<K>; picked: number[]; pick: (p: number[]) => void };

function List({ b, picked, pick }: Part<"lista">) {
  const done = b.items.filter((_, i) => picked.includes(i)).length;
  const toggle = (i: number) => {
    const next = picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i];
    if (next.length === b.items.length) feel.done(); else feel.tick();
    pick(next);
  };
  return (
    <section className="blk" aria-label={b.title || "Lista"}>
      <header><ListChecks size={18} /><b>{b.title || "Lista"}</b><small>{done} z {b.items.length}</small></header>
      <i className="blk-bar" aria-hidden="true"><motion.i initial={false} animate={{ width: `${(done / b.items.length) * 100}%` }} /></i>
      <ul className="blk-list">{b.items.map((t, i) => (
        <li key={i}><button type="button" role="checkbox" aria-checked={picked.includes(i)} onClick={() => toggle(i)}><i>{picked.includes(i) && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 480, damping: 17 }}><Check size={15} strokeWidth={3.4} /></motion.span>}</i><span>{t}</span></button></li>))}</ul>
    </section>
  );
}
function Quiz({ b, picked, pick }: Part<"quiz">) {
  const first = b.questions.findIndex((_, i) => (picked[i] ?? -1) < 0);
  const [at, setAt] = useState(first < 0 ? b.questions.length : first);
  const q = b.questions[at], mine = picked[at] ?? -1, good = b.questions.filter((x, i) => picked[i] === x.answer).length;
  const answer = (o: number) => {
    if (mine >= 0) return;
    if (o === q.answer) soundRight(); else soundWrong();
    pick(b.questions.map((_, i) => (i === at ? o : picked[i] ?? -1)));
  };
  if (!q) return (
    <section className="blk blk-end" aria-label="Wynik quizu">
      <motion.b initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }}>{good} z {b.questions.length}</motion.b>
      <p>{good === b.questions.length ? "Wszystko dobrze!" : good * 2 >= b.questions.length ? "Całkiem nieźle." : "Spokojnie, od tego jest quiz."}</p>
      <button type="button" className="secondary" onClick={() => { pick([]); setAt(0); }}>Zagraj jeszcze raz</button>
    </section>
  );
  return (
    <section className="blk" aria-label="Quiz">
      {b.questions.length > 1 && <div className="blk-dots" aria-label={`Pytanie ${at + 1} z ${b.questions.length}`}>{b.questions.map((x, i) => <i key={i} data-now={i === at} data-ok={(picked[i] ?? -1) < 0 ? undefined : picked[i] === x.answer} />)}</div>}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={at} className="blk-q" initial={{ opacity: 0, x: 26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -26, transition: { duration: 0.14 } }}>
          <b>{q.q}</b>
          {q.options.map((o, i) => (
            <motion.button type="button" key={i} disabled={mine >= 0} data-state={mine < 0 ? undefined : i === q.answer ? "ok" : i === mine ? "bad" : "off"} whileTap={{ scale: 0.97 }} onClick={() => answer(i)}>
              <span>{o}</span>{mine >= 0 && i === q.answer && <Check size={18} aria-label="dobra odpowiedź" />}{mine === i && i !== q.answer && <X size={18} aria-label="Twoja odpowiedź, błędna" />}
            </motion.button>))}
          {mine >= 0 && <motion.div className="blk-why" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><p><b>{mine === q.answer ? "Dobrze!" : "Prawie."}</b> {q.why}</p>
            <button type="button" className="primary small" onClick={() => setAt(at + 1)}>{at + 1 < b.questions.length ? "Dalej" : "Wynik"} <ArrowRight size={16} /></button></motion.div>}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
function Chart({ b }: { b: Of<"wykres"> }) {
  const max = Math.max(...b.bars.map((x) => x.value));
  return (
    <section className="blk" aria-label={b.title || "Wykres"}>
      {b.title && <header><b>{b.title}</b>{b.unit && <small>{b.unit}</small>}</header>}
      <ul className="blk-chart">{b.bars.map((x, i) => (
        <li key={i}><span>{x.label}</span><i><motion.i initial={{ width: 0 }} animate={{ width: `${(x.value / max) * 100}%` }} transition={{ type: "spring", stiffness: 70, damping: 17, delay: i * 0.05 }} /></i><b>{x.value.toLocaleString("pl")}</b></li>))}</ul>
    </section>
  );
}
function Compare({ b }: { b: Of<"porownanie"> }) {
  return (
    <section className="blk" aria-label={b.title || "Porównanie"}>
      <header><Scale size={18} /><b>{b.title || "Porównanie"}</b></header>
      <div className="blk-table" tabIndex={0} role="group" aria-label="Tabela, przewijana w bok"><table><thead><tr><td />{b.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}><th scope="row">{r.label}</th>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
    </section>
  );
}
/** Kroki odsłaniają się po jednym, żeby najpierw spróbować samodzielnie. */
function Steps({ b, picked, pick }: Part<"kroki">) {
  const shown = Math.min(b.steps.length, Math.max(1, picked[0] ?? 1)), rest = b.steps.length - shown;
  return (
    <section className="blk" aria-label={b.title || "Rozwiązanie krok po kroku"}>
      {b.title && <header><b>{b.title}</b><small>{shown} z {b.steps.length}</small></header>}
      <ol className="blk-steps">{b.steps.slice(0, shown).map((s, i) => (
        <motion.li key={i} initial={i ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }} data-last={i === b.steps.length - 1}><i>{i === b.steps.length - 1 ? <Check size={15} strokeWidth={3} /> : i + 1}</i><div><b>{s.title}</b><p>{s.text}</p></div></motion.li>))}</ol>
      {rest > 0 && <footer><button type="button" className="primary small" onClick={() => { feel.pop(shown); pick([shown + 1]); }}>{rest === 1 ? "Pokaż wynik" : "Następny krok"}</button>{rest > 1 && <button type="button" className="quiet" onClick={() => pick([b.steps.length])}>Pokaż wszystko</button>}</footer>}
    </section>
  );
}
function Interactive({ block: b, start, save }: { block: Block; start: number[]; save?: (p: number[]) => void }) {
  const [picked, setPicked] = useState(start);
  const pick = (p: number[]) => { setPicked(p); save?.(p); };
  if (b.kind === "wykres") return <Chart b={b} />;
  if (b.kind === "porownanie") return <Compare b={b} />;
  if (b.kind === "lista") return <List b={b} picked={picked} pick={pick} />;
  if (b.kind === "quiz") return <Quiz b={b} picked={picked} pick={pick} />;
  return <Steps b={b} picked={picked} pick={pick} />;
}

/** live: odpowiedź jeszcze płynie. save: zapisuje zaznaczenia przy wiadomości. */
export function Rich({ text, live = false, ticks, save }: { text: string; live?: boolean; ticks?: Record<string, number[]>; save?: (block: number, picked: number[]) => void }) {
  return pieces(text, live).map((p, i) => "text" in p ? <Markdown key={i} components={{ a: (x) => <a href={x.href} target="_blank" rel="noreferrer">{x.children}</a>, img: () => null }}>{p.text}</Markdown>
    : "making" in p ? <p key={i} className="blk-making" role="status">Przygotowuję {BLOCKS[p.making]}…</p>
    : <Interactive key={i} block={p.block} start={ticks?.[p.n] ?? []} save={save && ((picked) => save(p.n, picked))} />);
}
