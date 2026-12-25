// Nauka ze znajomymi. Bez wiadomości i bez wpisywania czegokolwiek: pseudonim wybiera się z listy, więc nikt nie zdradzi tu swoich danych ani nikogo nie obrazi.
export const NICKS = [
  "Bystra Fala", "Cichy Księżyc", "Dzielny Konik Morski", "Leniwa Foka", "Mała Muszelka", "Nocna Meduza", "Odważny Krab", "Promienna Rafa", "Rozbrykany Delfin", "Senny Wieloryb", "Skoczna Rybka", "Słoneczna Plaża",
  "Sprytna Ośmiornica", "Srebrna Kropla", "Szybki Żółw", "Tęczowy Koral", "Uważna Płaszczka", "Wesoły Bąbelek", "Wędrowna Wydra", "Zaczarowana Perła", "Zielony Wodorost", "Złota Rozgwiazda",
] as const;
export type Nick = (typeof NICKS)[number];
export const TEAM_MAX = 8;
export type Member = { nick: string; color: string; xp: number; done: number; me: boolean };
/** course: numer kursu na koncie tej osoby albo kod języka. total: ile lekcji ma kurs. */
export type Team = { code: string; course: string; title: string; total: number; members: Member[]; expires: string };
export type Invite = { title: string; lessons: number; people: number; free: string[]; member: boolean; expires: string };
export const TEAM_CODE = /^[\w-]{16}$/;
