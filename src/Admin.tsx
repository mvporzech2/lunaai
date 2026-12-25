// Panel administratora. Ten plik pobiera się dopiero po wejściu do panelu i nie zawiera żadnych danych: wszystko sprawdza i podaje server/admin.ts.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Ban, CheckCircle2, ChevronRight, ImageOff, KeyRound, ScrollText, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import { ADMIN_ACTIONS, type AdminBottle, type AdminList, type AdminLog, type AdminMessage, type AdminPhoto, type AdminTalk, type AdminUser } from "../shared/admin.ts";
import { GENDERS, RELATIONSHIPS, type Gender, type Me, type Relationship } from "../shared/types.ts";
import { api, ApiError, message } from "./api.ts";
import { sure } from "./Ask.tsx";
import { PinField } from "./Lock.tsx";
import { BackToMore } from "./More.tsx";
import { Choice, Gen, Modal, Page, useToast } from "./ui.tsx";
import "./admin.css";

const when = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const day = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const blockText = (u: AdminUser) => (u.block ? (u.block.until ? `Blokada do ${when(u.block.until)}` : "Blokada na stałe") : "");
/** Zapytanie do panelu. Gdy minął czas dostępu, wracamy do pytania o PIN. */
type Ask = <T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown) => Promise<T | null>;

export default function AdminPage({ me }: { me: Me }) {
  const toast = useToast(), [open, setOpen] = useState<boolean | null>(null), [picked, setPicked] = useState<AdminUser | null>(null), [view, setView] = useState<"users" | "log">("users");
  const ask: Ask = useCallback(async (method, path, body) => {
    try { const r = await api<never>(method, `/admin${path}`, body); setOpen(true); return r; }
    catch (e) { if (e instanceof ApiError && e.status === 428) setOpen(false); else toast(message(e)); return null; }
  }, [toast]);
  useEffect(() => { void ask("POST", "/search", {}); }, [ask]);
  return (
    <Page className="admin">
      {picked && open ? <button className="back-more" onClick={() => setPicked(null)}><ArrowLeft size={18} /> Wszyscy użytkownicy</button> : <BackToMore />}
      {open === null ? <div className="center-in"><Gen size={72} /></div>
        : !open ? <Gate me={me} onOpen={() => setOpen(true)} />
        : picked ? <Person key={picked.id} first={picked} ask={ask} gone={() => setPicked(null)} />
        : <>
          <h1>Admin panel</h1>
          <div className="admin-tabs"><Choice label="Widok" value={view} onChange={setView} options={[["users", "Użytkownicy"], ["log", "Dziennik działań"]]} /></div>
          {view === "users" ? <List ask={ask} pick={setPicked} /> : <Log ask={ask} />}
        </>}
    </Page>
  );
}

function Gate({ me, onOpen }: { me: Me; onOpen: () => void }) {
  const [pin, setPin] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); try { await api("POST", "/admin/open", { pin }); onOpen(); } catch (e) { setError(message(e)); setPin(""); setBusy(false); } };
  return (
    <section className="card admin-gate">
      <ShieldCheck size={44} />
      <h1>Admin panel</h1>
      {me.pin ? <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <p className="muted">Podaj swój PIN. Po 15 minutach bez działania panel sam się zamknie.</p>
        <PinField label="PIN" focus value={pin} onChange={setPin} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy || pin.length < 4}><KeyRound size={18} /> Otwórz panel</button>
      </form> : <><p className="muted">Panel pokazuje prywatne dane innych osób, więc otwiera się tylko z PIN-em. Ustaw go w Profilu, w części „Blokada”.</p><a className="primary" href="#profil">Przejdź do Profilu</a></>}
    </section>
  );
}

const Badges = ({ u }: { u: AdminUser }) => <>{u.admin && <i data-kind="admin">Administrator</i>}{u.block && <i data-kind="block">{blockText(u)}</i>}{!u.onboarded ? <i>Bez profilu</i> : u.minor && <i data-kind="minor">Poniżej 18 lat</i>}</>;

function List({ ask, pick }: { ask: Ask; pick: (u: AdminUser) => void }) {
  const [q, setQ] = useState(""), [data, setData] = useState<AdminList>(), [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => void ask<AdminList>("POST", "/search", { q }).then((d) => { if (on && d) setData(d); }), q ? 300 : 0);
    return () => { on = false; clearTimeout(t); };
  }, [q, ask]);
  const more = async () => { setBusy(true); const d = await ask<AdminList>("POST", "/search", { q, skip: data!.users.length }); if (d) setData({ total: d.total, users: [...data!.users, ...d.users.filter((u) => !data!.users.some((x) => x.id === u.id))] }); setBusy(false); };
  return (
    <section>
      <label className="search"><Search size={20} /><input type="search" value={q} maxLength={80} aria-label="Szukaj użytkownika" placeholder="Szukaj po imieniu albo adresie e-mail" onChange={(e) => setQ(e.target.value)} /></label>
      {!data ? <div className="center-in"><Gen size={64} /></div> : <>
        <h2 className="admin-count"><Users size={18} /> {q ? "Znalezione konta" : "Wszystkie konta"}: {data.total}</h2>
        <ul className="admin-list">{data.users.map((u, i) => (
          <motion.li key={u.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i % 40, 10) * 0.025 }}>
            <button onClick={() => pick(u)}>
              <span className="admin-who"><b>{u.name || "Bez imienia"}{u.age !== null && `, ${u.age}`}</b><small>{u.email || "brak adresu"}</small></span>
              <span className="admin-badges"><Badges u={u} /></span>
              <small className="admin-said">{plural(u.said, "wiadomość", "wiadomości", "wiadomości")}<br />{u.last ? `Ostatnia ${day(u.last)}` : `Konto od ${day(u.created)}`}</small><ChevronRight size={20} />
            </button>
          </motion.li>))}</ul>
        {!data.total && <p className="muted">Nikogo takiego nie ma.</p>}
        {data.users.length < data.total && <button className="secondary admin-more" disabled={busy} onClick={() => void more()}>Pokaż więcej</button>}
      </>}
    </section>
  );
}

function Log({ ask }: { ask: Ask }) {
  const [list, setList] = useState<AdminLog[] | null>();
  useEffect(() => { void ask<AdminLog[]>("GET", "/log").then(setList); }, [ask]);
  if (!list) return <div className="center-in"><Gen size={64} /></div>;
  return <section><p className="muted">Ostatnie 200 działań. Wpisu, którego nie rozpoznajesz, nie lekceważ: zmień PIN i wyloguj inne urządzenia w Profilu.</p>
    <ul className="admin-log">{list.map((l) => <li key={l.id}><ScrollText size={17} /><span><b>{ADMIN_ACTIONS[l.action]}</b>{l.who && <> • {l.who}</>}{l.detail && <small>{l.detail}</small>}</span><time>{when(l.at)}</time></li>)}</ul></section>;
}

type Tab = "data" | "talks" | "photos" | "bottles";
function Person({ first, ask, gone }: { first: AdminUser; ask: Ask; gone: () => void }) {
  const toast = useToast(), [u, setU] = useState(first), [tab, setTab] = useState<Tab>("data"), [blocking, setBlocking] = useState(false);
  const at = `/users/${u.id}`;
  const unblock = async () => { const r = await ask<AdminUser>("DELETE", `${at}/block`); if (r) { setU(r); toast("Konto odblokowane."); } };
  const remove = async () => {
    if (!await sure({ title: "Usunąć to konto?", what: `${u.name || "Bez imienia"}, ${u.email}`, text: "Znikną wszystkie rozmowy, zdjęcia i notatki tej osoby. Tego nie da się cofnąć. Osoba będzie mogła założyć nowe konto, więc jeśli ma nie wracać, lepiej ją zablokuj.", yes: "Usuń konto" })) return;
    if (await ask("DELETE", at)) { toast("Konto usunięte."); gone(); }
  };
  return (
    <>
      <header className="card admin-head">
        <div><h1>{u.name || "Bez imienia"}</h1><p className="muted">{u.email || "brak adresu"}</p><span className="admin-badges"><Badges u={u} /></span>{u.block?.reason && <p className="muted">Powód blokady: {u.block.reason}</p>}</div>
        <dl><div><dt>Konto od</dt><dd>{day(u.created)}</dd></div><div><dt>Wysłane wiadomości</dt><dd>{u.said}</dd></div><div><dt>Ostatnia</dt><dd>{u.last ? when(u.last) : "brak"}</dd></div><div><dt>PIN</dt><dd>{u.pin ? "ustawiony" : "brak"}</dd></div></dl>
        {!u.admin && <div className="set-actions">
          <button className="secondary" onClick={() => setBlocking(true)}><Ban size={17} /> {u.block ? "Zmień blokadę" : "Zablokuj"}</button>
          {u.block && <button className="secondary" onClick={() => void unblock()}><CheckCircle2 size={17} /> Odblokuj</button>}
          <button className="danger-link" onClick={() => void remove()}><Trash2 size={17} /> Usuń konto</button>
        </div>}
      </header>
      <div className="admin-tabs"><Choice label="Co pokazać" value={tab} onChange={setTab} options={[["data", "Dane"], ["talks", "Rozmowy"], ["photos", "Zdjęcia"], ["bottles", "Listy w butelce"]]} /></div>
      {tab === "data" && <EditForm u={u} ask={ask} saved={(x) => { setU(x); toast("Dane zapisane."); }} />}
      {tab === "talks" && <Talks at={at} ask={ask} />}
      {tab === "photos" && <Photos at={at} ask={ask} />}
      {tab === "bottles" && <Bottles at={at} ask={ask} />}
      {blocking && <BlockModal u={u} ask={ask} onClose={() => setBlocking(false)} saved={(x) => { setU(x); setBlocking(false); toast("Konto zablokowane."); }} />}
    </>
  );
}

function EditForm({ u, ask, saved }: { u: AdminUser; ask: Ask; saved: (u: AdminUser) => void }) {
  const [name, setName] = useState(u.name), [age, setAge] = useState(String(u.age ?? "")), [height, setHeight] = useState(String(u.height ?? "")), [gender, setGender] = useState(u.gender), [relationship, setRelationship] = useState(u.relationship), [busy, setBusy] = useState(false);
  if (!u.onboarded) return <p className="muted">Ta osoba zalogowała się, ale nie uzupełniła jeszcze profilu.</p>;
  const digits = (v: string) => v.replace(/\D/g, ""), adult = u.minor && Number(age) >= 18;
  const save = async () => {
    if (adult && !await sure({ title: "Wyłączyć ochronę niepełnoletnich?", what: `${u.name}, nowy wiek: ${age}`, text: "Luna zacznie rozmawiać z tą osobą jak z dorosłą. Zrób to tylko, gdy masz pewność co do wieku.", yes: "Zmień wiek", no: "Anuluj", icon: <ShieldCheck size={46} /> })) return;
    setBusy(true); const r = await ask<AdminUser>("PATCH", `/users/${u.id}`, { name, age: Number(age), height: Number(height), gender, relationship }); setBusy(false); if (r) saved(r);
  };
  return (
    <form className="card profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label>Imię<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <div className="admin-two"><label>Wiek<input inputMode="numeric" maxLength={3} value={age} onChange={(e) => setAge(digits(e.target.value))} /></label><label>Wzrost (cm)<input inputMode="numeric" maxLength={3} value={height} onChange={(e) => setHeight(digits(e.target.value))} /></label></div>
      <div className="field"><span>Płeć</span><Choice label="Płeć" options={Object.entries(GENDERS) as [Gender, string][]} value={gender} onChange={setGender} /></div>
      <div className="field"><span>Status związku</span><Choice label="Status związku" options={Object.entries(RELATIONSHIPS) as [Relationship, string][]} value={relationship} onChange={setRelationship} /></div>
      <p className="muted">Adres e-mail pochodzi z konta Google i nie da się go zmienić.</p>
      <button className="primary" disabled={busy}>Zapisz zmiany</button>
    </form>
  );
}

const TIMES: [string, string][] = [["1", "1 dzień"], ["7", "7 dni"], ["30", "30 dni"], ["own", "Inny czas"], ["ever", "Na stałe"]];
function BlockModal({ u, ask, saved, onClose }: { u: AdminUser; ask: Ask; saved: (u: AdminUser) => void; onClose: () => void }) {
  const [time, setTime] = useState("7"), [own, setOwn] = useState(""), [reason, setReason] = useState(u.block?.reason ?? ""), [busy, setBusy] = useState(false);
  const days = time === "ever" ? null : Number(time === "own" ? own : time);
  const go = async () => { setBusy(true); const r = await ask<AdminUser>("PUT", `/users/${u.id}/block`, { days, reason }); setBusy(false); if (r) saved(r); };
  return (
    <Modal title="Zablokuj konto" onClose={onClose}>
      <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <p>{u.name || u.email} nie wejdzie do Luny, dopóki trwa blokada. Dane zostaną na koncie.</p>
        <div className="field"><span>Na jak długo?</span><Choice label="Czas blokady" options={TIMES} value={time} onChange={setTime} /></div>
        {time === "own" && <label>Liczba dni<input autoFocus inputMode="numeric" maxLength={4} value={own} onChange={(e) => setOwn(e.target.value.replace(/\D/g, ""))} /></label>}
        <label>Powód (zobaczy go ta osoba)<input value={reason} maxLength={300} placeholder="Może zostać pusty" onChange={(e) => setReason(e.target.value)} /></label>
        <button className="primary coral" disabled={busy || days === 0}><Ban size={18} /> Zablokuj</button>
      </form>
    </Modal>
  );
}

/** Pobiera listę i pokazuje bąbelki albo informację, że nic tu nie ma. */
function Load<T>({ path, ask, empty, children }: { path: string; ask: Ask; empty: string; children: (list: T[]) => ReactNode }) {
  const [list, setList] = useState<T[] | null>();
  useEffect(() => { let on = true; setList(undefined); void ask<T[]>("GET", path).then((l) => { if (on) setList(l); }); return () => { on = false; }; }, [path, ask]);
  if (list === undefined) return <div className="center-in"><Gen size={64} /></div>;
  return !list ? <p className="muted">Nie udało się tego pobrać.</p> : list.length ? children(list) : <p className="muted">{empty}</p>;
}

function Talks({ at, ask }: { at: string; ask: Ask }) {
  const [talk, setTalk] = useState<AdminTalk | null>(null), top = useRef<HTMLElement>(null);
  useEffect(() => { if (talk) top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [talk]);
  if (talk) return (
    <section ref={top} className="admin-open">
      <button className="back-more" onClick={() => setTalk(null)}><ArrowLeft size={18} /> Wszystkie rozmowy</button><h2>{talk.title}</h2>
      <Load<AdminMessage> path={`${at}/talks/${talk.id}`} ask={ask} empty="Ta rozmowa jest pusta.">{(list) => <ol className="admin-talk">{list.map((m) => (
        <li key={m.id} data-mine={m.mine}>
          {m.photo && (m.hasPhoto ? <a href={`/api/admin${at}/photos/${m.photo}`} target="_blank" rel="noreferrer"><img src={`/api/admin${at}/photos/${m.photo}`} alt="Wysłane zdjęcie" loading="lazy" /></a> : <em><ImageOff size={16} /> Zdjęcie już usunięte</em>)}
          <p>{m.text}</p><small>{m.mine ? "Użytkownik" : "Luna"}, {when(m.at)}{m.support && " • pokazano numery pomocy"}</small>
        </li>))}</ol>}</Load>
    </section>
  );
  return <Load<AdminTalk> path={`${at}/talks`} ask={ask} empty="Ta osoba nie ma żadnych rozmów.">{(list) => <ul className="admin-list">{list.map((t) => (
    <li key={t.id}><button onClick={() => setTalk(t)}><span className="admin-who"><b>{t.title}</b><small>{when(t.updated)}</small></span><small className="admin-said">{plural(t.count, "wiadomość", "wiadomości", "wiadomości")}</small><ChevronRight size={20} /></button></li>))}</ul>}</Load>;
}

const Photos = ({ at, ask }: { at: string; ask: Ask }) => (
  <Load<AdminPhoto> path={`${at}/photos`} ask={ask} empty="Nie ma tu zdjęć. Wysłane zdjęcia znikają same po 30 dniach.">{(list) => <ul className="admin-photos">{list.map((p) => (
    <li key={p.id}><a href={`/api/admin${at}/photos/${p.id}`} target="_blank" rel="noreferrer"><img src={`/api/admin${at}/photos/${p.id}`} alt={`Zdjęcie z ${when(p.at)}`} loading="lazy" /></a><small>{when(p.at)}</small></li>))}</ul>}</Load>
);
const Bottles = ({ at, ask }: { at: string; ask: Ask }) => (
  <Load<AdminBottle> path={`${at}/bottles`} ask={ask} empty="Ta osoba nie wysłała żadnego listu w butelce.">{(list) => <ul className="admin-notes">{list.map((b) => (
    <li key={b.id} className="card"><p>{b.text}</p>{b.sign && <b>{b.sign}</b>}<small>{when(b.sent)} • {b.opened ? "otwarty" : "jeszcze nieotwarty"}{b.sunk && " • zatopiony"}{b.reported && " • zgłoszony przez odbiorcę"}</small></li>))}</ul>}</Load>
);
