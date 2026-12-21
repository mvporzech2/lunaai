// Ikony dolnego paska. Kształty z Lucide (ISC), rozbite na części, żeby każda ruszała się po swojemu. Ruch opisuje styles.css (.ni-*).
import type { ReactNode } from "react";

const Icon = ({ name, children }: { name: string; children: ReactNode }) => (
  <svg className={`ni ni-${name}`} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
/** Dymek podskakuje, a w środku ktoś pisze. */
export const TalkIcon = () => (
  <Icon name="talk">
    <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
    {[8, 12, 16].map((x) => <circle key={x} className="dot" cx={x} cy="12" r="1.15" fill="currentColor" stroke="none" />)}
  </Icon>
);
/** Okładka się uchyla, a serce na niej bije. */
export const DiaryIcon = () => (
  <Icon name="diary">
    <path className="cover" d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    <path className="heart" d="M8.62 9.8A2.25 2.25 0 1 1 12 6.836a2.25 2.25 0 1 1 3.38 2.966l-2.626 2.856a.998.998 0 0 1-1.507 0z" />
  </Icon>
);
/** W notesie wiersz po wierszu pojawia się tekst. */
export const NotesIcon = () => (
  <Icon name="notes">
    <rect width="16" height="20" x="4" y="2" rx="2" />
    <path d="M2 6h4M2 10h4M2 14h4M2 18h4" />
    {["M9.5 8h5", "M9.5 12H16", "M9.5 16H14"].map((d) => <path key={d} className="line" pathLength="1" d={d} />)}
  </Icon>
);
/** Serce uderza dwa razy, a linia tętna rysuje się od lewej. */
export const HealthIcon = () => (
  <Icon name="health">
    <path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5" />
    <path className="pulse" pathLength="1" d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </Icon>
);
/** Postać kiwa głową na powitanie, a ramiona lekko się unoszą. */
export const PersonIcon = () => (
  <Icon name="person">
    <circle className="head" cx="12" cy="8" r="5" />
    <path className="body" d="M20 21a8 8 0 0 0-16 0" />
  </Icon>
);
