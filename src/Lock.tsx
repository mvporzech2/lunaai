import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import { Delete, Fingerprint, MailCheck, MonitorSmartphone } from "lucide-react";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import type { Me } from "../shared/types.ts";
import type { Block } from "../shared/admin.ts";
import { api, message } from "./api.ts";
import { Logo, Modal, useToast, Waves } from "./ui.tsx";
import { sure } from "./Ask.tsx";
import { pushHere } from "./push.ts";

const AWAY_MS = 60_000;
export const markOpen = () => sessionStorage.setItem("luna-otwarta", "1");
export const isFreshTab = () => !sessionStorage.getItem("luna-otwarta");
/** Blokuje po minucie poza aplikacją. Nowo otwartą kartę blokuje App, zanim cokolwiek pokaże. */
export function useAutoLock(enabled: boolean, onLock: () => void) {
  useEffect(() => {
    if (!enabled) return;
    let left = 0;
    const change = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > AWAY_MS) { onLock(); void api("POST", "/lock").catch(() => {}); }
    };
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, [enabled, onLock]);
}

/** Konto zablokowane z panelu administratora. */
export function BlockedScreen({ block, onRetry, onLogout }: { block: Block; onRetry: () => void; onLogout: () => void }) {
  return (
    <main className="login lock">
      <Waves />
      <div className="lock-card reset-card">
        <Logo size={72} />
        <h1>Konto jest zablokowane</h1>
        <p className="muted">{block.until ? `Blokada kończy się ${new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(block.until))}. Twoje dane czekają na koncie.` : "Blokada jest na stałe."}</p>
        {block.reason && <p>Powód: {block.reason}</p>}
        <button className="primary" onClick={onRetry}>Sprawdź ponownie</button>
        <button className="quiet" onClick={onLogout}>Wyloguj się</button>
      </div>
    </main>
  );
}

/** size: ile cyfr ma PIN. Brak przy PIN-ach sprzed tej zmiany, do pierwszego odblokowania. */
type Info = { name: string; passkey: boolean; size: number | null };
export function LockScreen({ onOpen, onLogout }: { onOpen: () => void; onLogout: () => void }) {
  const [info, setInfo] = useState<Info>();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mailedTo, setMailedTo] = useState("");
  const opened = useCallback(() => { markOpen(); onOpen(); }, [onOpen]);
  useEffect(() => { api<Info>("GET", "/lock").then(setInfo, (e) => setError(message(e))); }, []);

  const size = info?.size ?? 0, most = size || 8, add = (n: string | number) => { if (!busy) setPin((p) => (p + n).slice(0, most)); };
  const submit = async () => {
    if (pin.length < (size || 4) || busy) return;
    setBusy(true); setError("");
    try { await api("POST", "/lock/open", { pin }); opened(); return; }
    catch (e) { setError(message(e)); setPin(""); setShake((n) => n + 1); }
    setBusy(false);
  };
  const touch = async () => {
    setError("");
    try {
      const optionsJSON = await api<Parameters<typeof startAuthentication>[0]["optionsJSON"]>("POST", "/lock/passkey/options");
      await api("POST", "/lock/passkey/open", await startAuthentication({ optionsJSON }));
      opened();
    } catch (e) { setError(e instanceof Error && e.name === "NotAllowedError" ? "Odblokowanie przerwane. Spróbuj jeszcze raz albo wpisz PIN." : message(e)); }
  };
  const forgot = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { setMailedTo((await api<{ email: string }>("POST", "/lock/forgot")).email); } catch (e) { setError(message(e)); }
    setBusy(false);
  };
  // Ostatnia cyfra od razu odblokowuje, bo wiadomo, ile ich jest.
  useEffect(() => { if (size && pin.length === size) void submit(); }, [pin, size]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) add(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) void submit();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return (
    <motion.main className="login lock" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <Waves />
      <div className="lock-card">
        <Logo size={72} />
        <h1>{info?.name ? `Cześć, ${info.name}` : "Luna"}</h1>
        <motion.div key={shake} className="pin-dots" role="img" aria-label={size ? `Wpisane cyfry: ${pin.length} z ${size}` : `Wpisane cyfry: ${pin.length}`} animate={shake ? { x: [0, -10, 9, -6, 4, 0] } : undefined} transition={{ duration: 0.4 }}>
          {/* Długości starszego PIN-u nie znamy, bo w bazie jest tylko jego skrót. Wtedy kropki pojawiają się dopiero z cyframi. */}
          {Array.from({ length: size || pin.length }, (_, i) => <motion.i key={i} data-on={i < pin.length} initial={size ? false : { scale: 0 }} animate={{ scale: i < pin.length ? 1 : 0.75 }} />)}
        </motion.div>
        <p className="error" role="alert">{error}</p>
        {info && !size && !error && <p className="pin-hint">Wpisz swój PIN i dotknij „Odblokuj”. Potem zapamiętam, ile ma cyfr.</p>}
        <div className="keypad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <motion.button key={n} whileTap={{ scale: 0.88 }} onClick={() => add(n)}>{n}</motion.button>)}
          {info?.passkey ? <motion.button whileTap={{ scale: 0.88 }} aria-label="Odblokuj palcem lub twarzą" onClick={() => void touch()}><Fingerprint size={26} /></motion.button> : <span />}
          <motion.button whileTap={{ scale: 0.88 }} onClick={() => add(0)}>0</motion.button>
          <motion.button whileTap={{ scale: 0.88 }} aria-label="Usuń ostatnią cyfrę" onClick={() => setPin((p) => p.slice(0, -1))}><Delete size={24} /></motion.button>
        </div>
        <button className="primary" disabled={pin.length < (size || 4) || busy} onClick={() => void submit()}>Odblokuj</button>
        {mailedTo ? <motion.p className="mailed" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}><MailCheck size={20} /><span>Wysłaliśmy link do ustawienia nowego PIN-u na <b>{mailedTo}</b>. Działa przez 30 minut.</span></motion.p>
          : <button className="quiet" disabled={busy} onClick={() => void forgot()}>Nie pamiętam PIN-u</button>}
        <button className="quiet" onClick={onLogout}>Wyloguj się</button>
      </div>
    </motion.main>
  );
}

export const PinField = ({ label, value, onChange, focus }: { label: string; value: string; onChange: (v: string) => void; focus?: boolean }) => (
  <label>{label}<input autoFocus={focus} type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} /></label>
);
export function LockSettings({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast();
  const [form, setForm] = useState<"set" | "off" | null>(null), [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(""), [pin, setPin] = useState(""), [again, setAgain] = useState(""), [error, setError] = useState("");
  const [passkey, setPasskey] = useState<boolean | null>(null);
  useEffect(() => {
    if (!me.pin) { setPasskey(null); return; }
    void (async () => {
      if (!browserSupportsWebAuthn() || !await platformAuthenticatorIsAvailable()) return;
      setPasskey((await api<Info>("GET", "/lock")).passkey);
    })().catch(() => {});
  }, [me.pin]);
  const save = async () => {
    if (!/^\d{4,8}$/.test(pin)) return setError("PIN musi mieć od 4 do 8 cyfr.");
    if (pin !== again) return setError("PIN-y się różnią.");
    setBusy(true); setError("");
    try { await api("PUT", "/lock/pin", { pin, ...(me.pin && { current }) }); markOpen(); setMe({ ...me, pin: true }); setForm(null); toast("PIN ustawiony. Luna zablokuje się po minucie poza aplikacją."); } catch (e) { setError(message(e)); setCurrent(""); }
    setBusy(false);
  };
  const off = async () => {
    setBusy(true); setError("");
    try { await api("DELETE", "/lock/pin", { current }); setMe({ ...me, pin: false }); setForm(null); } catch (e) { setError(message(e)); setCurrent(""); }
    setBusy(false);
  };
  const others = async () => {
    if (!(await sure({ title: "Wylogować inne urządzenia?", text: "Luna zostanie otwarta tylko tutaj. Na pozostałych urządzeniach trzeba będzie zalogować się od nowa.", yes: "Wyloguj", no: "Anuluj", icon: <MonitorSmartphone size={46} /> }))) return;
    try { const { closed } = await api<{ closed: number }>("DELETE", "/sessions/others", { endpoint: await pushHere() }); toast(closed ? "Gotowe. Luna jest teraz otwarta tylko na tym urządzeniu." : "Nie ma innych zalogowanych urządzeń."); } catch (e) { toast(message(e)); }
  };
  const addPasskey = async () => {
    try {
      const optionsJSON = await api<Parameters<typeof startRegistration>[0]["optionsJSON"]>("POST", "/lock/passkey/new");
      await api("PUT", "/lock/passkey", await startRegistration({ optionsJSON }));
      setPasskey(true); toast("Gotowe. Odblokujesz Lunę palcem lub twarzą.");
    } catch (e) { toast(e instanceof Error && e.name === "NotAllowedError" ? "Przerwano." : message(e)); }
  };
  const open = (which: "set" | "off") => { setCurrent(""); setPin(""); setAgain(""); setError(""); setForm(which); };
  return (
    <section className="card setting">
      <h2>Blokada</h2>
      <p className="muted">{me.pin ? "Luna pyta o PIN przy otwarciu i po minucie poza aplikacją." : "Ustaw PIN, żeby nikt inny nie przeczytał Twoich rozmów na tym urządzeniu."}</p>
      <div className="set-actions">
        <button className="secondary" onClick={() => open("set")}>{me.pin ? "Zmień PIN" : "Ustaw PIN"}</button>
        {passkey === false && <button className="secondary" onClick={() => void addPasskey()}><Fingerprint size={17} /> Dodaj palec lub twarz</button>}
        {me.pin && <button className="danger-link" onClick={() => open("off")}>Wyłącz blokadę</button>}
      </div>
      <div className="set-actions"><button className="secondary" onClick={() => void others()}><MonitorSmartphone size={17} /> Wyloguj inne urządzenia</button></div>
      {form === "off" && <Modal title="Wyłączyć blokadę?" onClose={() => setForm(null)}>
        <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void off(); }}>
          <p>Każdy, kto weźmie to urządzenie, zobaczy Twoje rozmowy.</p>
          <PinField label="Obecny PIN" focus value={current} onChange={setCurrent} />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary coral" disabled={busy || current.length < 4}>Wyłącz blokadę</button>
        </form>
      </Modal>}
      {form === "set" && <Modal title={me.pin ? "Nowy PIN" : "Ustaw PIN"} onClose={() => setForm(null)}>
        <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
          {me.pin && <PinField label="Obecny PIN" focus value={current} onChange={setCurrent} />}
          <PinField label={me.pin ? "Nowy PIN (4 do 8 cyfr)" : "PIN (4 do 8 cyfr)"} focus={!me.pin} value={pin} onChange={setPin} />
          <PinField label="Powtórz PIN" value={again} onChange={setAgain} />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy || (me.pin && current.length < 4)}>Zapisz PIN</button>
        </form>
      </Modal>}
    </section>
  );
}

/** Strona z linku w mailu: ustawienie nowego PIN-u. */
export function PinReset({ token, onDone }: { token: string; onDone: () => void }) {
  const [state, setState] = useState<"check" | "form" | "gone" | "done">("check");
  const [name, setName] = useState("");
  const [pin, setPin] = useState(""), [again, setAgain] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ name: string }>("POST", "/pin-reset/check", { token }).then((r) => { setName(r.name); setState("form"); }, (e) => { setError(message(e)); setState("gone"); });
  }, [token]);
  const save = async () => {
    if (!/^\d{4,8}$/.test(pin)) return setError("PIN musi mieć od 4 do 8 cyfr.");
    if (pin !== again) return setError("PIN-y się różnią.");
    setBusy(true); setError("");
    try { await api("POST", "/pin-reset", { token, pin }); setState("done"); }
    catch (e) { setError(message(e)); if (e instanceof Error && /wygasł/.test(e.message)) setState("gone"); }
    setBusy(false);
  };
  return (
    <motion.main className="login lock" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Waves />
      <div className="lock-card reset-card">
        <Logo size={72} />
        {state === "check" && <p className="muted">Sprawdzam link…</p>}
        {state === "gone" && <>
          <h1>Link nie działa</h1>
          <p className="muted">{error}</p>
          <button className="primary" onClick={onDone}>Przejdź do Luny</button>
        </>}
        {state === "form" && <>
          <h1>{name ? `${name}, ustaw nowy PIN` : "Ustaw nowy PIN"}</h1>
          <p className="muted">Od 4 do 8 cyfr. Stary PIN przestanie działać.</p>
          <form className="profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <label>Nowy PIN<input autoFocus type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
            <label>Powtórz PIN<input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))} /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>Zapisz nowy PIN</button>
          </form>
        </>}
        {state === "done" && <motion.div className="reset-done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
          <h1>Gotowe!</h1>
          <p className="muted">Nowy PIN już działa. Odblokuj nim Lunę na każdym urządzeniu.</p>
          <button className="primary" onClick={onDone}>Przejdź do Luny</button>
        </motion.div>}
      </div>
    </motion.main>
  );
}
