import { useState } from "react";
import { motion } from "motion/react";
import { Download, LogOut, Trash2 } from "lucide-react";
import { GENDERS, RELATIONSHIPS, type Gender, type Me, type Relationship } from "../shared/types.ts";
import { api, message } from "./api.ts";
import { Choice, Modal, Page, useToast } from "./ui.tsx";

export function ProfilePage({ me, setMe }: { me: Me; setMe: (m: Me | null) => void }) {
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [height, setHeight] = useState(String(me.height ?? ""));
  const [gender, setGender] = useState(me.gender!);
  const [relationship, setRelationship] = useState(me.relationship!);
  const [healthTab, setHealthTab] = useState(me.hasHealth);
  const [deleting, setDeleting] = useState(false);
  const dirty = name !== me.name || height !== String(me.height) || gender !== me.gender || relationship !== me.relationship || (gender === "female" && healthTab !== me.hasHealth);

  const save = async () => {
    try { setMe(await api<Me>("PATCH", "/me", { name, height: Number(height), gender, relationship, healthTab: gender === "female" && healthTab })); toast("Zapisano profil."); }
    catch (e) { toast(message(e)); }
  };
  const leave = async (method: "POST" | "DELETE", path: string) => {
    try { await api(method, path); location.hash = ""; setMe(null); } catch (e) { toast(message(e)); }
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
      <div className="card rows">
        <a href="/api/export" download><Download size={19} /> Pobierz moje dane</a>
        <button onClick={() => void leave("POST", "/auth/logout")}><LogOut size={19} /> Wyloguj się</button>
        <button className="danger" onClick={() => setDeleting(true)}><Trash2 size={19} /> Usuń konto i wszystkie dane</button>
      </div>
      {deleting && (
        <Modal title="Usunąć konto?" onClose={() => setDeleting(false)}>
          <p>Znikną rozmowy, notatki i kalendarz. Tego nie da się cofnąć.</p>
          <div className="modal-actions"><button className="secondary" onClick={() => setDeleting(false)}>Zostaw konto</button><button className="primary coral" onClick={() => void leave("DELETE", "/account")}>Usuń konto</button></div>
        </Modal>
      )}
    </Page>
  );
}
