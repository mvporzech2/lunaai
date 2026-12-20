import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check } from "lucide-react";
import { GENDERS, RELATIONSHIPS, type Gender, type Me, type Relationship } from "../shared/types.ts";
import { api, message, today } from "./api.ts";
import { Logo, Choice, Orb, useToast, Waves } from "./ui.tsx";
import { Avatar, LookEditor } from "./Avatar.tsx";
import { FLO_EMPTY, FLO_MAX, FloPicker } from "./FloPicker.tsx";
import type { Look } from "../shared/look.ts";
import { parseFlo, type FloPreview } from "../shared/flo.ts";

const ERRORS: Record<string, string> = {
  google: "Logowanie przez Google nie udało się. Spróbuj jeszcze raz.",
  "google-brak": "Logowanie Google nie jest jeszcze skonfigurowane. Uzupełnij GOOGLE_CLIENT_ID i GOOGLE_CLIENT_SECRET w pliku .env.",
};

export function Login({ onDone }: { onDone: () => void }) {
  const [options, setOptions] = useState<{ google: boolean; dev: boolean }>();
  const [error, setError] = useState(() => ERRORS[new URLSearchParams(location.search).get("blad") ?? ""] ?? "");
  useEffect(() => {
    history.replaceState(null, "", location.pathname);
    api<{ google: boolean; dev: boolean }>("GET", "/auth/options").then(setOptions, (e) => setError(message(e)));
  }, []);
  return (
    <motion.main className="login" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <Waves />
      <motion.div className="login-card" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
        <Logo size={112} />
        <h1>Opowiedz, co u Ciebie</h1>
        <p>Luna słucha, odpowiada i sama prowadzi notatki o tym, co dla Ciebie ważne. To sztuczna inteligencja.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <a className="google" href="/api/auth/google">
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9A24 24 0 0 0 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9a11 11 0 0 1-4.8 7.2l7.7 6c4.5-4.2 7.2-10.4 7.2-17.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2A24 24 0 0 0 24 48z" /></svg>
          Kontynuuj z Google
        </a>
        {options?.dev && <button className="quiet" onClick={() => api("POST", "/auth/dev").then(onDone, (e) => setError(message(e)))}>Wejdź na konto testowe</button>}
        <small>Dla osób od 13 lat.</small>
      </motion.div>
    </motion.main>
  );
}

type HealthChoice = "flo" | "tab" | "none";
// Import z Flo przy rejestracji jest chwilowo wyłączony, bo go przebudowujemy. Żeby włączyć: opróżnij HEALTH_OFF.
const HEALTH_OFF: HealthChoice[] = ["flo"];
const HEALTH_CHOICES: [HealthChoice, string][] = [["flo", "Tak, i zaimportuj dane z Flo (wkrótce)"], ["tab", "Tak, zacznę od zera"], ["none", "Nie, nie chcę tej zakładki"]];
const MINOR_HIDDEN: Relationship[] = ["engaged", "married"];

export function Onboarding({ me, onDone }: { me: Me; onDone: (m: Me) => void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState(me.name);
  const [gender, setGender] = useState<Gender | null>(null);
  const toast = useToast();
  const [health, setHealth] = useState<HealthChoice | null>(null);
  const [flo, setFlo] = useState<{ found: FloPreview; name: string } | null>(null);
  const [look, setLook] = useState<Look>({});
  const [age, setAge] = useState("");
  const [height, setHeight] = useState("");
  const [relationship, setRelationship] = useState<Relationship | null>(null);
  const [consent, setConsent] = useState(false);
  const [parentConsent, setParentConsent] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const years = Number(age);

  const statuses = (Object.entries(RELATIONSHIPS) as [Relationship, string][]).filter(([k]) => years >= 18 || !MINOR_HIDDEN.includes(k));
  const steps: { title: string; hint: string; body: ReactNode; check: () => string }[] = [
    {
      title: "Jak masz na imię?", hint: "Tak będę się do Ciebie zwracać.",
      body: <input autoFocus aria-label="Imię" value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />,
      check: () => (name.trim() ? "" : "Wpisz imię."),
    },
    {
      title: "Jaka jest Twoja płeć?", hint: "Dzięki temu wiem, jak się do Ciebie zwracać i od czego zacząć Twoją postać.",
      body: <Choice label="Płeć" options={Object.entries(GENDERS) as [Gender, string][]} value={gender} onChange={setGender} />,
      check: () => (gender ? "" : "Wybierz jedną z odpowiedzi."),
    },
    ...(gender === "female" ? [{
      title: "Chcesz zakładkę Zdrowie?", hint: HEALTH_OFF.includes("flo") ? "To kalendarz okresu, prognozy i dziennik objawów. Import z Flo wróci wkrótce." : "To kalendarz okresu, prognozy i dziennik objawów. Możesz od razu przenieść dane z Flo.",
      body: (
        <>
          <Choice label="Zakładka Zdrowie" options={HEALTH_CHOICES} value={health} onChange={setHealth} off={HEALTH_OFF} />
          {health === "flo" && !HEALTH_OFF.includes("flo") && (
            <motion.div className="flo-step" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              {flo ? <p className="flo-ready"><Check size={18} /><span><b>{flo.name}</b>Znalezione okresy: {flo.found.periods.length}. Dodam je na końcu rejestracji.</span><button type="button" className="quiet" onClick={() => setFlo(null)}>Zmień</button></p>
                : <><FloPicker onFile={(f) => void pickFlo(f)} /><p className="muted">Nie masz jeszcze pliku? Przejdź dalej. Dodasz go później w zakładce Zdrowie.</p></>}
            </motion.div>
          )}
        </>
      ),
      check: () => (health ? "" : "Wybierz jedną z odpowiedzi."),
    }] : []),
    {
      title: "Ile masz lat?", hint: "Od wieku zależy, jak z Tobą rozmawiam. Później nie zmienisz go w aplikacji.",
      body: <div className="unit"><input autoFocus aria-label="Wiek" inputMode="numeric" value={age} maxLength={3} onChange={(e) => setAge(e.target.value.replace(/\D/g, ""))} /><span>lat</span></div>,
      check: () => (!age || years > 120 ? "Wpisz swój wiek." : years < 13 ? "Luna jest dla osób od 13 lat. Wróć do nas, gdy będziesz starszy lub starsza." : ""),
    },
    {
      title: "Ile masz wzrostu?", hint: "Trafi do Twoich informacji, a postać 3D dostanie podobny.",
      body: <div className="unit"><input autoFocus aria-label="Wzrost" inputMode="numeric" value={height} maxLength={3} onChange={(e) => setHeight(e.target.value.replace(/\D/g, ""))} /><span>cm</span></div>,
      check: () => (Number(height) >= 80 && Number(height) <= 250 ? "" : "Wpisz wzrost w centymetrach, np. 168."),
    },
    {
      title: "Jaki jest Twój status związku?", hint: "Jeśli coś się zmieni, po prostu mi o tym napisz.",
      body: <Choice label="Status związku" options={statuses} value={relationship} onChange={setRelationship} />,
      check: () => (relationship && statuses.some(([k]) => k === relationship) ? "" : "Wybierz jedną z odpowiedzi."),
    },
    {
      title: "Poznaj swoją postać", hint: "Dopasuj ją teraz albo później napisz mi, jak wyglądasz.",
      body: <><Avatar look={look} gender={gender} height={Number(height) || 168} age={years || 25} /><LookEditor look={look} gender={gender} onChange={(c) => setLook((l) => ({ ...l, ...c }))} /></>,
      check: () => "",
    },
    {
      title: "Ostatnia rzecz: Twoje dane", hint: "Notatki widzisz tylko Ty. W każdej chwili możesz je pobrać albo usunąć.",
      body: (
        <div className="consents">
          <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>Zgadzam się, żeby Luna zapisywała notatki z rozmów, także o zdrowiu, związkach i samopoczuciu, oraz wysyłała ich treść do dostawcy modelu AI (NVIDIA), aby przygotować odpowiedź.</span></label>
          {years < 16 && <label><input type="checkbox" checked={parentConsent} onChange={(e) => setParentConsent(e.target.checked)} />
            <span>Mój rodzic lub opiekun wie o tym koncie i się na nie zgadza.</span></label>}
          <p>Rozmawiasz ze sztuczną inteligencją. Może się mylić i nie zastępuje lekarza ani psychologa.</p>
        </div>
      ),
      check: () => (!consent ? "Bez tej zgody nie mogę prowadzić notatek." : years < 16 && !parentConsent ? "Potrzebna jest zgoda rodzica lub opiekuna." : ""),
    },
  ];

  // Plik czytamy w przeglądarce; na serwer trafiają same daty i objawy, i to dopiero po wyrażeniu zgody.
  const pickFlo = async (file: File) => {
    setError("");
    if (file.size > FLO_MAX) { setError("Plik jest za duży. Wybierz plik do 12 MB."); return; }
    const found = parseFlo(await file.text(), today(), years >= 18);
    if (found.periods.length || found.logs.length) setFlo({ found, name: file.name });
    else setError(FLO_EMPTY);
  };
  const move = (to: number) => { setError(""); setDir(to > step ? 1 : -1); setStep(to); };
  const next = async () => {
    const problem = steps[step].check();
    if (problem) { setError(problem); return; }
    if (step < steps.length - 1) { move(step + 1); return; }
    setSaving(true);
    try {
      const created = await api<Me>("POST", "/onboarding", {
        name, gender, age: years, height: Number(height), relationship, consent, look,
        parentConsent: years < 16 && parentConsent, healthTab: gender === "female" && health !== "none",
      });
      if (created.hasHealth && health === "flo" && !HEALTH_OFF.includes("flo") && flo) {
        // Konto już istnieje, więc błąd importu nie może zatrzymać rejestracji.
        try { await api("POST", "/health/import", flo.found); toast("Dane z Flo są już w zakładce Zdrowie."); }
        catch { toast("Nie udało się dodać danych z Flo. Spróbuj ponownie w zakładce Zdrowie."); }
      }
      onDone(created);
    }
    catch (e) { setError(message(e)); setSaving(false); }
  };
  const s = steps[step];
  return (
    <motion.main className="login" exit={{ opacity: 0 }}>
      <Waves />
      <form className="wizard" noValidate onSubmit={(e) => { e.preventDefault(); void next(); }}>
        <div className="wizard-top">
          <button type="button" className="icon" aria-label="Wstecz" disabled={!step} onClick={() => move(step - 1)}><ArrowLeft size={20} /></button>
          <div className="progress" role="progressbar" aria-label="Postęp" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
            <motion.div initial={false} animate={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </div>
          <Orb size={40} active={saving} />
        </div>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={step} custom={dir} className="wizard-step" initial={{ opacity: 0, x: 46 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 * dir, transition: { duration: 0.15 } }}>
            <h1>{s.title}</h1><p>{s.hint}</p>{s.body}
          </motion.div>
        </AnimatePresence>
        <p className="error" role="alert">{error}</p>
        <motion.button className="primary" whileTap={{ scale: 0.97 }} disabled={saving}>{step < steps.length - 1 ? "Dalej" : "Zaczynamy"}</motion.button>
      </form>
    </motion.main>
  );
}
