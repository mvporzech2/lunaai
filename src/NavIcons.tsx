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
/** Postać kiwa głową na powitanie, a ramiona lekko się unoszą. */
export const PersonIcon = () => (
  <Icon name="person">
    <circle className="head" cx="12" cy="8" r="5" />
    <path className="body" d="M20 21a8 8 0 0 0-16 0" />
  </Icon>
);
/** Kafelki wyskakują po kolei, jak w samej zakładce. */
export const MoreIcon = () => (
  <Icon name="more">
    {[[3, 3, 7, 9], [14, 3, 7, 5], [14, 12, 7, 9], [3, 16, 7, 5]].map(([x, y, w, h]) => <rect key={`${x}${y}`} className="tile-i" x={x} y={y} width={w} height={h} rx="1.4" />)}
  </Icon>
);
