// Impreza na jednym telefonie: talie kart dla grupy. Bez alkoholu i podtekstów, a karty „grown” widzą tylko dorośli.
export type DeckId = "who" | "rather" | "talk" | "dare" | "charades" | "never" | "bluff";
export type Card = { deck: DeckId; text: string; /** Drugi wybór w talii „Wolisz”. */ other?: string };
type Raw = string | [string, string];
type Deck = { label: string; text: string; how: string; cards: Raw[]; grown?: Raw[] };
export const PLAYERS = { min: 2, max: 10 }, NAME_MAX = 14, ROUNDS = [10, 20, 30] as const, CHARADES_SECS = 60, THEME_MAX = 60;

export const DECKS: Record<DeckId, Deck> = {
  who: { label: "Kto z nas", text: "Wszyscy wskazują naraz", how: "Na trzy wszyscy wskazują jedną osobę. Zaznacz, na kogo padło najwięcej głosów.", cards: [
    "Kto z nas najdłużej wybiera, co zjeść?", "Kto z nas zasnąłby na horrorze?", "Kto z nas zgubiłby się we własnym mieście?", "Kto z nas ma najwięcej otwartych kart w przeglądarce?", "Kto z nas śmieje się w najgorszym momencie?",
    "Kto z nas poradziłby sobie na bezludnej wyspie?", "Kto z nas odpisuje po trzech dniach, jakby nic się nie stało?", "Kto z nas zna najwięcej tekstów piosenek?", "Kto z nas pierwszy zaprzyjaźniłby się z kosmitą?", "Kto z nas rozmawia ze zwierzętami jak z ludźmi?",
    "Kto z nas zostanie kiedyś sławny?", "Kto z nas najgorzej kłamie?", "Kto z nas zawsze ma przy sobie coś do jedzenia?", "Kto z nas opowiedziałby cały film, zanim inni go obejrzą?", "Kto z nas najszybciej rozładuje telefon?",
    "Kto z nas rozpłacze się na bajce?", "Kto z nas przeczytałby regulamin do końca?", "Kto z nas zrobiłby najlepszą imprezę urodzinową?", "Kto z nas ma najbardziej zaraźliwy śmiech?", "Kto z nas spóźniłby się na własny ślub?", "Kto z nas przygarnąłby pięć kotów naraz?", "Kto z nas pierwszy wstaje na wyjeździe?" ],
    grown: ["Kto z nas odpisuje na służbowe maile na urlopie?", "Kto z nas rzuciłby pracę i wyjechał w Bieszczady?", "Kto z nas ma najwięcej kabli „na wszelki wypadek”?", "Kto z nas najbardziej cieszy się z nowej gąbki do naczyń?"] },
  rather: { label: "Wolisz", text: "Dwie opcje, jedna drużyna", how: "Osoba, której tura trwa, zgaduje po cichu, co wybierze większość. Potem wszyscy pokazują swój wybór.", cards: [
    ["Umieć latać, ale tylko metr nad ziemią", "Znikać na zawołanie, ale tylko w nocy"], ["Rozmawiać ze zwierzętami", "Znać wszystkie języki świata"], ["Mieszkać w domku na drzewie", "Mieszkać na łodzi"], ["Zawsze mówić rymami", "Zawsze mówić szeptem"], ["Cofnąć się w czasie o 100 lat", "Przenieść się o 100 lat do przodu"],
    ["Pizza na śniadanie", "Naleśniki na kolację"], ["Tydzień bez telefonu", "Tydzień bez muzyki"], ["Mieć klona", "Mieć pilota do zatrzymywania czasu"], ["Lato przez cały rok", "Zima przez cały rok"], ["Zjeść cytrynę bez krzywienia się", "Zjeść łyżkę musztardy"],
    ["Mieć trzecią rękę", "Mieć oczy z tyłu głowy"], ["Spotkać smoka", "Spotkać jednorożca"], ["Znać zakończenie każdego filmu", "Zapominać każdy film po obejrzeniu"], ["Pływać z rekinami", "Skoczyć ze spadochronem"], ["Śpiewać zamiast mówić", "Tańczyć zamiast chodzić"],
    ["Mieć basen pełen galaretki", "Mieć pokój pełen balonów"], ["Zawsze być za wcześnie", "Zawsze być na ostatnią chwilę"], ["Sprzątać cały dom", "Gotować dla dwudziestu osób"], ["Umieć czytać w myślach", "Umieć przewidywać pogodę bez pomyłki"], ["Spać w namiocie", "Spać w igloo"] ],
    grown: [["Czterodniowy tydzień pracy", "Dwa miesiące urlopu"], ["Mieszkanie w centrum", "Dom pod lasem"], ["Zawsze wolne miejsce parkingowe", "Nigdy więcej kolejek"]] },
  talk: { label: "Pytania", text: "Szczere, ale lekkie", how: "Odpowiada osoba, której tura trwa. Nikt nie musi mówić więcej, niż chce.", cards: [
    "Jaki jest Twój najdziwniejszy talent?", "Co ostatnio rozbawiło Cię do łez?", "Jaką supermoc weźmiesz na jeden dzień i co wtedy zrobisz?", "Jaka piosenka zawsze poprawia Ci humor?", "Co było Twoją największą kulinarną wpadką?", "Za co lubisz osobę po swojej lewej stronie?",
    "Jakie miejsce chcesz kiedyś zobaczyć?", "Jakie wspomnienie z dzieciństwa zawsze Cię rozczula?", "Jaki był Twój najdziwniejszy sen?", "Co robisz, gdy nikt nie patrzy?", "Jaką bajkę możesz oglądać bez końca?", "Co zabierasz na bezludną wyspę, jeśli telefon odpada?", "Z kim z historii chcesz zjeść obiad?",
    "Jaki komplement pamiętasz do dziś?", "Co ostatnio zrobiło na Tobie duże wrażenie?", "Jaki jest Twój najlepszy sposób na zły dzień?", "Jaki był Twój największy dziecięcy strach?", "Gdyby powstał o Tobie film, jaki miałby tytuł?", "Jaką drobną rzecz robisz inaczej niż wszyscy?", "Za co dziś czujesz wdzięczność?", "Jakie jedzenie mogłoby dla Ciebie nie istnieć?", "Co powiesz sobie sprzed pięciu lat?" ],
    grown: ["Jaka była Twoja pierwsza praca i co z niej pamiętasz?", "Na co wydajesz pieniądze bez wyrzutów sumienia?", "W jakiej chwili dotarło do Ciebie, że to już dorosłość?", "Która z Twoich randek była największą katastrofą?"] },
  dare: { label: "Zadania", text: "Krótko i śmiesznie", how: "Zadanie wykonuje osoba, której tura trwa. Można odpuścić bez tłumaczenia.", cards: [
    "Opowiedz, jak minął Ci dzień, udając komentatora sportowego.", "Zatańcz przez 15 sekund bez muzyki.", "Powiedz trzy miłe rzeczy o osobie po prawej stronie.", "Zrób najbardziej przerażającą minę, jaką potrafisz.", "Mów szeptem aż do swojej następnej tury.", "Zaśpiewaj refren dowolnej piosenki jak śpiewak operowy.",
    "Stój na jednej nodze, dopóki ktoś nie policzy do dwudziestu.", "Udawaj ulubione zwierzę, aż ktoś zgadnie jakie.", "Sprzedaj grupie przedmiot, który leży najbliżej Ciebie.", "Narysuj aksolotla z zamkniętymi oczami.", "Wymyśl uścisk dłoni z osobą naprzeciwko.", "Powiedz alfabet od tyłu, tak daleko, jak dasz radę.",
    "Przedstaw się tak, jakby zapowiadano Cię na wielkiej gali.", "Zrób z grupą zdjęcie w najdziwniejszych pozach.", "Opowiedz żart. Jeśli nikt się nie zaśmieje, opowiedz drugi.", "Wymyśl reklamę zwykłej wody w 20 sekund.", "Przejdź przez pokój jak robot, któremu kończy się bateria.", "Naśladuj kogoś z grupy, aż inni zgadną, o kogo chodzi.",
    "Powiedz „stół z powyłamywanymi nogami” trzy razy bardzo szybko.", "Wymyśl nowe święto i opowiedz, jak się je obchodzi.", "Zbuduj wieżę z pięciu rzeczy, które masz pod ręką.", "Mów wierszem przez całą minutę." ],
    grown: ["Odegraj rozmowę o pracę na stanowisko testera poduszek.", "Opowiedz o swoim zawodzie tak, żeby zrozumiał pięciolatek."] },
  charades: { label: "Kalambury", text: "Pokazuj bez słów", how: "Hasło widzi tylko osoba, której tura trwa. Ma minutę, żeby je pokazać bez mówienia.", cards: [
    "Karaluch na nartach", "Kot, który widzi ogórka", "Mycie zębów dinozaurowi", "Spóźnienie na pociąg", "Orkiestra pszczół", "Zgubiony but Kopciuszka", "Jedzenie bardzo ostrej papryki", "Pingwin na wakacjach", "Szukanie zasięgu", "Bitwa na poduszki", "Robot, który się zakochał", "Żaba w restauracji", "Parkowanie statku kosmicznego",
    "Babcia na deskorolce", "Kichający smok", "Pierwszy dzień w szkole", "Próba złapania muchy", "Lody w upale", "Samolot z papieru", "Mim uwięziony w windzie", "Spacer pod wiatr", "Gotowanie spaghetti", "Budzik w poniedziałek", "Nurek i ciekawska ośmiornica" ],
    grown: ["Składanie szafy bez instrukcji", "Rozliczenie podatków", "Rozmowa wideo bez dźwięku"] },
  never: { label: "Ręka w górę", text: "Kto to zna z życia?", how: "Rękę podnosi każdy, komu się to zdarzyło. Zaznacz te osoby, a jedna z nich opowiada historię.", cards: [
    "Ręka w górę, kto udawał, że zna piosenkę.", "Ręka w górę, kto pomylił obcą osobę ze znajomą.", "Ręka w górę, kto zjadł deser przed obiadem.", "Ręka w górę, kto szukał telefonu, trzymając go w ręce.", "Ręka w górę, kto rozmawiał z rośliną.", "Ręka w górę, kto przespał swój przystanek.",
    "Ręka w górę, kto wysłał wiadomość do złej osoby.", "Ręka w górę, kto daje koncerty pod prysznicem.", "Ręka w górę, kto płakał ze śmiechu w tym miesiącu.", "Ręka w górę, kto wszedł w szklane drzwi.", "Ręka w górę, kto wyszedł z domu w dwóch różnych skarpetkach.", "Ręka w górę, kto odmachał komuś, kto machał do innej osoby.",
    "Ręka w górę, kto obejrzał cały serial w jeden weekend.", "Ręka w górę, kto wszedł do pokoju i zapomniał po co.", "Ręka w górę, kto ćwiczył rozmowę przez telefon, zanim zadzwonił.", "Ręka w górę, kto zjadł coś, co spadło na podłogę.", "Ręka w górę, kto powiedział nauczycielce „mamo”.", "Ręka w górę, kto otwierał lodówkę pięć razy z nadzieją, że coś się pojawi." ],
    grown: ["Ręka w górę, kto kupił coś w nocy przez internet i rano o tym nie pamiętał.", "Ręka w górę, kto udawał, że właśnie zrywa mu połączenie.", "Ręka w górę, kto odłożył pranie na krzesło i ono tam mieszka."] },
  bluff: { label: "Prawda czy ściema", text: "Opowiedz i nie daj się złapać", how: "Osoba, której tura trwa, po cichu wybiera: prawda albo ściema. Opowiada, a reszta głosuje.", cards: [
    "Opowiedz o najdziwniejszej rzeczy, jaką masz w pokoju.", "Opowiedz o spotkaniu z dzikim zwierzęciem.", "Opowiedz o nagrodzie, którą udało Ci się zdobyć.", "Opowiedz o najgorszych wakacjach.", "Opowiedz o swoim ukrytym talencie.", "Opowiedz o spotkaniu z kimś znanym.", "Opowiedz o najdziwniejszym prezencie.",
    "Opowiedz o czymś, co udało się zepsuć w pięć sekund.", "Opowiedz o swojej najkrótszej pasji.", "Opowiedz o rekordzie, który należy do Ciebie.", "Opowiedz o najdziwniejszym daniu w swoim życiu.", "Opowiedz o rodzinnej legendzie.", "Opowiedz o czymś, co udało się znaleźć na ulicy.", "Opowiedz o swoim przezwisku i skąd się wzięło." ] },
};
export const DECK_IDS = Object.keys(DECKS) as DeckId[];
/** Talie, które Luna umie dopisać na własny temat. Kalambury i pytania wychodzą jej najlepiej. */
export const LUNA_DECKS = ["who", "talk", "dare", "charades"] as const;

const mix = <T>(list: T[], random: () => number): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Układa karty na całą grę: talie zmieniają się po kolei, a pytania nie wracają, dopóki są nowe. Karty Luny idą pierwsze. */
export function deal(decks: DeckId[], rounds: number, minor: boolean, own: Card[] = [], random = Math.random): Card[] {
  const ids = mix(decks.length ? decks : DECK_IDS, random);
  const piles = new Map(ids.map((deck) => [deck, [...mix(own.filter((c) => c.deck === deck), random), ...mix([...DECKS[deck].cards, ...(minor ? [] : DECKS[deck].grown ?? [])], random).map((c): Card => (typeof c === "string" ? { deck, text: c } : { deck, text: c[0], other: c[1] }))]]));
  const out: Card[] = [];
  for (let i = 0; out.length < rounds && [...piles.values()].some((p) => p.length); i++) { const c = piles.get(ids[i % ids.length])!.shift(); if (c) out.push(c); }
  return out;
}
/** Miejsca na podium. Remis daje to samo miejsce. */
export function podium<T extends { score: number }>(players: T[]): (T & { place: number })[] {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return sorted.map((p) => ({ ...p, place: sorted.findIndex((x) => x.score === p.score) + 1 }));
}
