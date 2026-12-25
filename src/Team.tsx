// Nauka ze znajomymi: wspólny pasek, zaproszenie linkiem i dołączanie. Bez wiadomości, imion i profili.
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, ChevronRight, Copy, Dices, Droplets, LogOut, Share2, UserPlus, Users } from "lucide-react";
import { NICKS, TEAM_CODE, TEAM_MAX, type Invite, type Team } from "../shared/team.ts";
import { NAKED, type FullWear } from "../shared/wardrobe.ts";
import { api, message } from "./api.ts";
import { sure } from "./Ask.tsx";
import { Pluska } from "./Pluska.tsx";
import { Modal, Orb, useToast } from "./ui.tsx";

const KEY = "luna-razem";
/** Kod z linku czeka w karcie, aż ktoś się zaloguje i odblokuje Lunę. */
export function takeInvite() {
  const m = /^#razem=([\w-]+)$/.exec(location.hash);
  if (!m) return;
  if (TEAM_CODE.test(m[1])) sessionStorage.setItem(KEY, m[1]);
  history.replaceState(null, "", `${location.pathname}${location.search}#nauka`);
}
export const invited = () => sessionStorage.getItem(KEY);
export const forgetInvite = () => sessionStorage.removeItem(KEY);
const linkTo = (code: string) => `${location.origin}/#razem=${code}`;
const people = (n: number) => (n === 1 ? "1 osoba" : n > 1 && n < 5 ? `${n} osoby` : `${n} osób`);
const some = (list: readonly string[], n = 6) => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, x]) => x);
const Tiny = ({ color, size = 46 }: { color: string; size?: number }) => <Pluska size={size} act="plywa" wear={{ ...NAKED, color: color as FullWear["color"] }} />;

export async function shareTeam(t: { code: string; title: string }, toast: (s: string) => void) {
  const url = linkTo(t.code);
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title: "Uczmy się razem", text: `Dołącz do mojego kursu „${t.title}” w Lunie`, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url); toast("Link skopiowany. Wyślij go znajomym."); } catch { toast(url); }
}

function NickPicker({ free, nick, setNick }: { free: readonly string[]; nick: string; setNick: (n: string) => void }) {
  const [shown, setShown] = useState(() => some(free));
  return (
    <fieldset className="nicks"><legend>Wybierz pseudonim</legend>
      <div role="radiogroup" aria-label="Pseudonim">{shown.map((n) => <motion.button type="button" key={n} role="radio" aria-checked={nick === n} whileTap={{ scale: 0.94 }} onClick={() => setNick(n)}>{n}</motion.button>)}</div>
      {free.length > 6 && <button type="button" className="quiet" onClick={() => { setShown(some(free)); setNick(""); }}><Dices size={17} /> Pokaż inne</button>}
      <small className="muted">Znajomi zobaczą tylko pseudonim, kolor Pluski, krople i liczbę lekcji. Nie zobaczą Twojego imienia, maila ani wieku.</small>
    </fieldset>
  );
}

export function InviteBox({ course, title, team, onClose, onTeams }: { course: string; title: string; team?: Team; onClose: () => void; onTeams: (t: Team[]) => void }) {
  const toast = useToast(), [nick, setNick] = useState(""), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const make = async () => { setBusy(true); try { onTeams(await api<Team[]>("POST", "/teams", { course, nick })); } catch (e) { toast(message(e)); } setBusy(false); };
  const copy = async () => { try { await navigator.clipboard.writeText(linkTo(team!.code)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast("Zaznacz link i skopiuj go ręcznie."); } };
  return (
    <Modal title="Uczcie się razem" onClose={onClose}>
      <div className="team-hug" aria-hidden="true"><Tiny color="mietowa" size={76} /><Pluska size={104} group="joy" /><Tiny color="lawendowa" size={76} /></div>
      {team ? <>
        <p>Wyślij ten link znajomym. Każda osoba dostanie własną kopię kursu „{title}”, a krople zbierzecie wspólnie.</p>
        <div className="team-link"><input readOnly aria-label="Link do zaproszenia" value={linkTo(team.code)} onFocus={(e) => e.currentTarget.select()} /><button className="secondary" onClick={() => void copy()}>{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "Skopiowany" : "Kopiuj"}</button></div>
        <button className="primary big" onClick={() => void shareTeam(team, toast)}><Share2 size={18} /> Udostępnij</button>
        <small className="muted">Dołączyć może każdy, kto ma link, najwyżej {TEAM_MAX} osób razem z Tobą.</small>
      </> : <>
        <p>Zaproś znajomych do kursu „{title}”. Zobaczycie wspólny postęp, bez rozmów i bez profili.</p>
        <NickPicker free={NICKS} nick={nick} setNick={setNick} />
        <button className="primary big" disabled={busy || !nick} onClick={() => void make()}><UserPlus size={18} /> Zrób zaproszenie</button>
      </>}
    </Modal>
  );
}

export function JoinBox({ code, onClose, onJoined }: { code: string; onClose: () => void; onJoined: (t: Team[], code: string) => void }) {
  const toast = useToast(), [inv, setInv] = useState<Invite>(), [bad, setBad] = useState(""), [nick, setNick] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { api<Invite>("GET", `/teams/${code}`).then(setInv, (e) => setBad(message(e))); }, [code]);
  const join = async () => {
    setBusy(true);
    try { onJoined(await api<Team[]>("POST", `/teams/${code}/join`, { nick }), code); }
    catch (e) { toast(message(e)); setBusy(false); api<Invite>("GET", `/teams/${code}`).then((i) => { setInv(i); setNick(""); }, () => {}); }
  };
  return (
    <Modal title="Zaproszenie do nauki" onClose={onClose}>
      {bad ? <><div className="team-hug"><Pluska size={110} mood="sad" /></div><p>{bad}</p><button className="secondary" onClick={onClose}>Zamknij</button></>
        : !inv ? <div className="center-in"><Orb size={56} active /></div>
        : inv.member ? <><div className="team-hug"><Pluska size={110} mood="proud" /></div><p>Należysz już do tej drużyny. Kurs „{inv.title}” czeka w Nauce.</p><button className="primary big" onClick={onClose}>Do nauki</button></>
        : inv.people >= TEAM_MAX ? <><div className="team-hug"><Pluska size={110} mood="sad" /></div><p>W tej drużynie jest już komplet, czyli {TEAM_MAX} osób.</p><button className="secondary" onClick={onClose}>Zamknij</button></>
        : <>
          <div className="team-hug"><Pluska size={120} act="macha" /></div>
          <div className="invite-what"><b>{inv.title}</b><span>{inv.lessons} lekcji, w drużynie {people(inv.people)}</span></div>
          <NickPicker key={inv.free.join()} free={inv.free} nick={nick} setNick={setNick} />
          <button className="primary big" disabled={busy || !nick} onClick={() => void join()}><Users size={18} /> Dołączam</button>
        </>}
    </Modal>
  );
}

export function TeamCard({ team: t, onTeams, onEnter }: { team: Team; onTeams: (t: Team[]) => void; onEnter: () => void }) {
  const toast = useToast(), done = t.members.reduce((n, m) => n + m.done, 0), all = t.total * t.members.length, drops = t.members.reduce((n, m) => n + m.xp, 0);
  const leave = async () => { if (!await sure({ title: "Wyjść z drużyny?", what: t.title, text: "Kurs i Twój postęp zostaną, znikniesz tylko ze wspólnego paska.", yes: "Wyjdź", icon: <Pluska size={96} mood="sad" /> })) return; try { onTeams(await api("DELETE", `/teams/${t.code}`)); } catch (e) { toast(message(e)); } };
  return (
    <motion.article className="team" layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      <header><button className="team-go" onClick={onEnter}><h3>{t.title}</h3><ChevronRight size={20} /></button><button className="icon" aria-label={`Zaproś do kursu ${t.title}`} title="Zaproś" onClick={() => void shareTeam(t, toast)}><UserPlus size={18} /></button><button className="icon" aria-label={`Wyjdź z drużyny ${t.title}`} title="Wyjdź" onClick={() => void leave()}><LogOut size={17} /></button></header>
      <div className="team-bar" role="progressbar" aria-label="Wspólny postęp" aria-valuemin={0} aria-valuemax={all} aria-valuenow={done}><motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(3, (done / Math.max(1, all)) * 100)}%` }} transition={{ type: "spring", stiffness: 40, damping: 13 }} /></div>
      <p>Razem: {done} z {all} lekcji, <Droplets size={14} /> {drops}</p>
      <ul>{t.members.map((m) => <li key={m.nick} data-me={m.me}><Tiny color={m.color} /><b>{m.me ? "Ty" : m.nick}</b><small>{m.done} z {t.total}</small></li>)}
        {t.members.length < TEAM_MAX && <li><button className="team-plus" aria-label="Zaproś kolejną osobę" onClick={() => void shareTeam(t, toast)}><UserPlus size={18} /></button><b>Zaproś</b></li>}</ul>
    </motion.article>
  );
}
