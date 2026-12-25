import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Download, LogOut, Moon, Sun, SunMoon, Trash2 } from "lucide-react";
import { GENDERS, RELATIONSHIPS, type Gender, type Me, type Relationship } from "../shared/types.ts";
import { api, message } from "./api.ts";
import { Choice, Modal, Page, useToast } from "./ui.tsx";
import { forgetDraft } from "./Chat.tsx";

import { forgetBottle } from "./Bottle.tsx";
import { forgetParty } from "./Party.tsx";
import { forgetNotes } from "./notes.ts";
import { forgetPlans } from "./Plans.tsx";
import { forgetLetter } from "./Letters.tsx";
import { forgetInvite } from "./Team.tsx";
import { LockSettings, PinField } from "./Lock.tsx";
import { StyleSettings } from "./Style.tsx";
import { FeelSettings } from "./Feel.tsx";
import { savedTheme, setTheme, type Theme } from "./theme.ts";
import { isPushOn, needsInstall, pushOff, pushOn, pushReady } from "./push.ts";

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Jasny", icon: Sun }, { id: "dark", label: "Ciemny", icon: Moon }, { id: "system", label: "Jak w telefonie", icon: SunMoon },
];
function Appearance() {
  const [theme, pick] = useState(savedTheme);
  return (
    <section className="card setting">
      <h2>Motyw</h2>
      <p className="muted">Ciemny motyw jest łagodniejszy dla oczu wieczorem. Wybór zapamiętujemy na tym urządzeniu.</p>
      <div className="themes" role="radiogroup" aria-label="Motyw aplikacji">
        {THEMES.map(({ id, label, icon: Icon }) => (
          <motion.button key={id} role="radio" aria-checked={theme === id} whileTap={{ scale: 0.95 }} onClick={() => { pick(id); setTheme(id); }}>
            <Icon size={18} /> {label}
          </motion.button>
        ))}
      </div>
    </section>
  );
}

function Notifications({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast();
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { isPushOn().then(setOn, () => {}); }, []);
  const toggle = async () => {
    setBusy(true);
    try { if (on) await pushOff(); else await pushOn(); setOn(!on); } catch (e) { toast(message(e)); }
    setBusy(false);
  };
  const details = async (value: boolean) => { setMe({ ...me, pushDetails: value }); try { await api("PUT", "/push/details", { on: value }); } catch (e) { setMe({ ...me, pushDetails: !value }); toast(message(e)); } };
  return (
    <section className="card setting">
      <h2>Powiadomienia</h2>
      <p className="muted">Najwyżej jedno wieczorem: plany na jutro, ważne daty{me.hasHealth && ", zbliżający się okres"} i podsumowanie tygodnia.</p>
      {needsInstall ? <p>Na iPhonie najpierw dodaj Lunę do ekranu początkowego: w Safari wybierz Udostępnij, potem „Do ekranu początkowego”, i otwórz ją stamtąd.</p>
        : !pushReady ? <p>Ta przeglądarka nie obsługuje powiadomień.</p> : <>
          <div className="set-actions"><button className={on ? "secondary" : "primary"} disabled={busy} onClick={() => void toggle()}>{on ? "Wyłącz powiadomienia" : "Włącz powiadomienia"}</button></div>
          {on && <label className="check"><input type="checkbox" checked={me.pushDetails} onChange={(e) => void details(e.target.checked)} /><span>Pokazuj szczegóły na zablokowanym ekranie</span></label>}
        </>}
    </section>
  );
}

export function ProfilePage({ me, setMe, logOut }: { me: Me; setMe: (m: Me | null) => void; logOut: () => Promise<void> }) {
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [height, setHeight] = useState(String(me.height ?? ""));
  const [gender, setGender] = useState(me.gender!);
  const [relationship, setRelationship] = useState(me.relationship!);
  const [healthTab, setHealthTab] = useState(me.hasHealth);
  const [deleting, setDeleting] = useState(false), [pin, setPin] = useState(""), [wrong, setWrong] = useState("");
  const dirty = name !== me.name || height !== String(me.height) || gender !== me.gender || relationship !== me.relationship || (gender === "female" && healthTab !== me.hasHealth);

  const save = async () => {
    try { setMe(await api<Me>("PATCH", "/me", { name, height: Number(height), gender, relationship, healthTab: gender === "female" && healthTab })); toast("Zapisano profil."); }
    catch (e) { toast(message(e)); }
  };
  const remove = async () => {
    setWrong("");
    // Powiadomienia wyłączamy na końcu, żeby pomyłka w PIN-ie ich nie zabrała.
    try { await api("DELETE", "/account", { current: pin }); await pushOff().catch(() => {}); forgetDraft(); forgetLetter(); forgetBottle(); forgetParty(); forgetInvite(); forgetNotes(); forgetPlans(); location.hash = ""; setMe(null); } catch (e) { setWrong(message(e)); setPin(""); }
  };
  return (
    <Page>
      <h1>Profil</h1>
      <p className="muted">{me.email}</p>
      <form className="card profile-form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label>Imię<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <label>Wzrost (cm)<input inputMode="numeric" maxLength={3} value={height} onChange={(e) => setHeight(e.target.value.replace(/\D/g, ""))} /></label>
        <div className="field"><span>Wiek</span><p>{me.age}. Wieku nie można zmienić w aplikacji, bo zależą od niego zasady bezpieczeństwa.</p></div>
        <div className="field"><span>Płeć</span><Choice label="Płeć" options={Object.entries(GENDERS) as [Gender, string][]} value={gender} onChange={setGender} /></div>
        {gender === "female" && <label className="check"><input type="checkbox" checked={healthTab} onChange={(e) => setHealthTab(e.target.checked)} /><span>Pokazuj zakładkę Zdrowie z kalendarzem cyklu</span></label>}
        <div className="field"><span>Status związku</span><Choice label="Status związku" value={relationship} onChange={setRelationship}
          options={(Object.entries(RELATIONSHIPS) as [Relationship, string][]).filter(([k]) => !me.minor || k === me.relationship || (k !== "married" && k !== "engaged"))} /></div>
        <motion.button className="primary" whileTap={{ scale: 0.97 }} disabled={!dirty}>Zapisz zmiany</motion.button>
      </form>
      <StyleSettings me={me} setMe={setMe} />
      <Appearance />
      <FeelSettings />
      <Notifications me={me} setMe={setMe} />
      <LockSettings me={me} setMe={setMe} />
      <p className="muted who-sees">Dostęp do konta, rozmów, wysłanych zdjęć i listów w butelce ma też administrator Luny.</p>
      <div className="card rows">
        <a href="/api/export" download><Download size={19} /> Pobierz moje dane</a>
        <button onClick={() => void logOut()}><LogOut size={19} /> Wyloguj się</button>
        <button className="danger" onClick={() => { setPin(""); setWrong(""); setDeleting(true); }}><Trash2 size={19} /> Usuń konto i wszystkie dane</button>
      </div>
      {deleting && (
        <Modal title="Usunąć konto?" onClose={() => setDeleting(false)}>
          <p>Znikną rozmowy, notatki, dziennik, listy i kalendarz. Tego nie da się cofnąć.</p>
          {me.pin && <div className="profile-form"><PinField label="Obecny PIN" focus value={pin} onChange={setPin} /></div>}
          {wrong && <p className="error" role="alert">{wrong}</p>}
          <div className="modal-actions"><button className="secondary" onClick={() => setDeleting(false)}>Zostaw konto</button><button className="primary coral" disabled={me.pin && pin.length < 4} onClick={() => void remove()}>Usuń konto</button></div>
        </Modal>
      )}
    </Page>
  );
}
