// Słownik Luny: odmiana imion, pewne poprawki pisowni i ściąga z form, na których model się myli.
// Znalazłeś nowy błąd w odpowiedziach? Dopisz go tutaj: do FIXES, gdy zawsze jest błędem, a do FORMS, gdy zależy od zdania.

/** Pary „błędnie → dobrze”. Tylko takie, które są błędem w każdym zdaniu, bo kod podmienia je bez pytania modelu. */
const FIXES: Record<string, string> = {
  "titration": "miareczkowanie",
  "wogóle": "w ogóle", "wogle": "w ogóle", "narazie": "na razie", "napewno": "na pewno", "poprostu": "po prostu",
  "odrazu": "od razu", "conajmniej": "co najmniej", "przedewszystkim": "przede wszystkim", "przedemną": "przede mną",
  "spowrotem": "z powrotem", "z pod": "spod", "z poza": "spoza", "z za": "zza", "wkońcu": "w końcu", "wzamian": "w zamian", "naogół": "na ogół",
  "wrazie": "w razie", "tymbardziej": "tym bardziej", "tymsamym": "tym samym", "niewiem": "nie wiem", "niema za co": "nie ma za co", "niemożna": "nie można",
  "niechcę": "nie chcę", "niechcesz": "nie chcesz", "niemasz": "nie masz", "niemam": "nie mam",
  "wziąść": "wziąć", "włanczać": "włączać", "włancz": "włącz", "wyłanczać": "wyłączać", "przyszłem": "przyszedłem", "poszłem": "poszedłem", "wyszłem": "wyszedłem",
  "bynajmiej": "bynajmniej", "przynajmiej": "przynajmniej", "najmiej": "najmniej", "dopuki": "dopóki", "wkrutce": "wkrótce", "zasniesz": "zaśniesz", "zasnie": "zaśnie", "cię": "Cię", "ciebie": "Ciebie", "tobie": "Tobie", "tobą": "Tobą", "rużnica": "różnica",
  "rozumię": "rozumiem", "umię": "umiem", "lubiałaś": "lubiłaś", "lubiałeś": "lubiłeś", "lubiałam": "lubiłam", "wziełaś": "wzięłaś", "wziełam": "wzięłam", "zaczełaś": "zaczęłaś", "zaczełam": "zaczęłam",
  "w każdym bądź razie": "w każdym razie", "cofnąć się do tyłu": "cofnąć się", "kontynuować dalej": "kontynuować",
  "w dniu dzisiejszym": "dzisiaj", "na dzień dzisiejszy": "na dziś", "półtorej roku": "półtora roku", "półtorej dnia": "półtora dnia", "półtorej miesiąca": "półtora miesiąca", "półtora godziny": "półtorej godziny",
  "po najmniejszej linii oporu": "po linii najmniejszego oporu", "ubrać kurtkę": "założyć kurtkę", "ubierz kurtkę": "załóż kurtkę", "ubrać buty": "założyć buty",
  "krwawienie menstruacyjna": "krwawienie menstruacyjne", "błona śluzowe": "błona śluzowa", "jajeczka dojrzewa": "jajeczko dojrzewa", "jajeczko dojrzewają": "jajeczko dojrzewa",
  "to nie robi sensu": "to nie ma sensu", "robi sens": "ma sens", "na końcu dnia": "ostatecznie",
  "zostało trzy dni": "zostały trzy dni", "zostało dwa dni": "zostały dwa dni", "zostało cztery dni": "zostały cztery dni", "zostało 2 dni": "zostały 2 dni", "zostało 3 dni": "zostały 3 dni", "zostało 4 dni": "zostały 4 dni",
  "zostały pięć dni": "zostało pięć dni", "zostało jeden dzień": "został jeden dzień", "zostało 1 dzień": "został 1 dzień",
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WRONG = new RegExp(`(?<![\\p{L}\\d])(${Object.keys(FIXES).sort((a, b) => b.length - a.length).map(esc).join("|")})(?![\\p{L}\\d])`, "giu");
const upper = (s: string) => s.charAt(0).toLocaleUpperCase("pl") + s.slice(1);

/** Reguły pewne w każdym zdaniu: „ze stałą”, „we wtorek”, „około 14.”, „przy zmiennym oprocentowaniu”. */
const RULES: [RegExp, string][] = [
  [/(?<![\p{L}\d])([Zz]) (?=(?:[Ss]z|[śźższŚŹŻSZ])(?![zi])[bcćdfghjklłmnńprstwzźż])/gu, "$1e "],
  [/(?<![\p{L}\d])([Ww]) (?=[wfWF][bcćdfghjklłmnńprstwzźż])/gu, "$1e "],
  [/(?<!\p{L})([Ww])okół (?=(?:godziny )?\d)/gu, "$1OKOŁO "],
  [/(\p{L}{2,}[nwł])ej (?=\p{L}+(?:ani|eni)u(?!\p{L}))/gu, "$1ym "],
];
/** Poprawki, których kod jest pewny: pisownia, cudzysłowy, myślniki i odstępy. Kodu i adresów nie rusza. */
export function tidy(text: string): string {
  const rules = (s: string) => RULES.reduce((t, [from, to]) => t.replace(from, to), s).replaceAll("WOKOŁO", "Około").replaceAll("wOKOŁO", "około");
  return text.split(/(```[\s\S]*?```|`[^`\n]*`|https?:\/\/\S+)/).map((part, i) => i % 2 ? part : rules(part)
    .replace(WRONG, (w) => { const good = FIXES[w.toLocaleLowerCase("pl")]; return /^\p{Lu}/u.test(w) ? upper(good) : good; })
    .replace(/"([^"\n]+)"/g, "„$1”").replace(/“([^“”\n]+)”/g, "„$1”")
    .replace(/[ \t]*—[ \t]*/g, " – ").replace(/^ – /gm, "– ")
    .replace(/(\p{L}|\d) +([,;:!?])(?=\s|$)/gu, "$1$2").replace(/(\p{L}) +\.(?=\s|$)/gu, "$1.")).join("");
}

/** Ściąga do instrukcji modelu: formy zależne od zdania. */
export const FORMS = `- Liczebniki: 1 dzień został, 2, 3, 4 dni zostały, 5 i więcej dni zostało; 2 godziny minęły, 5 godzin minęło; dwoje dzieci, troje rodzeństwa; półtora roku, półtorej godziny; dwudziesty pierwszy grudnia, ale „21 grudnia”.
- Rodzaj i zgoda w zdaniu: to krwawienie (od pierwszego krwawienia), ta miesiączka, ten okres, to jajeczko dojrzewa, ta owulacja, ta błona śluzowa, ten skurcz, ta siła (tę siłę czujesz), ten poziom.
- Biernik: tę książkę, tę rozmowę, tę sprawę, ale tą drogą, z tą osobą. Dopełniacz po przeczeniu: nie mam czasu, nie znam tej osoby, nie widzę problemu.
- Rząd czasowników: używać czegoś, szukać czegoś, słuchać kogoś, potrzebować czegoś, bać się czegoś, ufać komuś, pomagać komuś, dziękować komuś, rozmawiać o czymś z kimś, zależeć od czegoś, interesować się czymś, uczyć się czegoś, przyglądać się czemuś, życzyć czegoś.
- Czas i przyimki: około 14. dnia (nie „wokół”), w poniedziałek, we wtorek, w środę, za tydzień, od poniedziałku do piątku, przed snem, na sprawdzianie, w pracy, na uczelni, na studiach, u lekarza, do lekarza.
- Bezokolicznik i 1. osoba: wziąć, włączyć, umiem, rozumiem, lubiłam, wzięłam, zaczęłam, poszedłem, przyszłam.
- „Bynajmniej” znaczy „wcale nie”, a „przynajmniej” to „chociaż”. „Tylko” to nie „tylko że”. „Dwa razy więcej”, nie „dwa razy tyle więcej”.
- Kalki, których unikasz, i to, co piszesz zamiast nich: „adresować problem” → „zająć się problemem”; „to ma sens” → „to rozsądne” albo „rozumiem dlaczego”; „jestem tu dla Ciebie” → „możesz na mnie liczyć”; „wziąć swój czas” → „nie śpiesz się”; „czuć się komfortowo” → „czuć się swobodnie”; „na koniec dnia” → „ostatecznie”; „dedykowany” → „przeznaczony”; „aplikować o pracę” → „starać się o pracę”; „coś Ci podpowiada?” → „masz przeczucie?”; „przestrzeń na emocje” → „czas na emocje”.
- Przecinek stawiasz przed: że, żeby, bo, ale, który, gdy, kiedy, jeśli, więc, choć, zanim. Nie stawiasz go przed pojedynczym: i, oraz, lub, albo, ani.
- Skróty i liczby: np., m.in., tzn., ok., godz. 18:30, 14. dzień, 20%, 3,5 km.`;

/** Przykłady dla korekty: para „zdanie z błędami, zdanie poprawne”. Ostatni pokazuje, że dobrego tekstu się nie rusza. */
export const PROOF_EXAMPLES: [string, string][] = [
  ["Czas liczy się w sekundach, drodze w metrach, a prędkości w kilometrach na godzinę. Przy wysokiej ciśnieniu lepiej unikać kawy z dużą ilości cukru.", "Czas liczy się w sekundach, drogę w metrach, a prędkość w kilometrach na godzinę. Przy wysokim ciśnieniu lepiej unikać kawy z dużą ilością cukru."],
  ["To dobry moment, żeby porozmawiać z szefową bez zbyt szybko podejmowania decyzji. Zadanie z szkoły możesz zrobić wokół 18, a potem odpocząć.", "To dobry moment, żeby porozmawiać z szefową bez zbyt szybkiego podejmowania decyzji. Zadanie ze szkoły możesz zrobić około 18, a potem odpocząć."],
  ["Gorączce często towarzyszy dreszcze i ból głowy. Ta wiadomość czytasz pewnie już w łóżku, więc śpij dobrze.", "Gorączce często towarzyszą dreszcze i ból głowy. Tę wiadomość czytasz pewnie już w łóżku, więc śpij dobrze."],
  ["Zaplanuj to wcześniej, żeby nie zastał Cię ten termin nieprzygotowana. Zapisz, ile pracy doszło Ci do robienia.", "Zaplanuj to wcześniej, żeby ten termin Cię nie zaskoczył. Zapisz, ile pracy Ci doszło."],
  ["Masz prawo być zła. Daj sobie wieczór na ochłonięcie, a jutro napisz do niej kilka słów.", "Masz prawo być zła. Daj sobie wieczór na ochłonięcie, a jutro napisz do niej kilka słów."],
];

// ---------- wołacz ----------
const IRREGULAR: Record<string, string> = {
  Paweł: "Pawle", Piotr: "Piotrze", Kacper: "Kacprze", Aleksander: "Aleksandrze", Sylwester: "Sylwestrze", Marek: "Marku", Kuba: "Kubo", Jakub: "Jakubie",
  Ksawery: "Ksawery", Tadeusz: "Tadeuszu", Mieszko: "Mieszko", Karol: "Karolu", Leon: "Leonie", Gaweł: "Gawle", Alex: "Alex", Max: "Max", Maks: "Maksie", Alan: "Alanie", Brajan: "Brajanie",
  Ola: "Olu", Ala: "Alu", Ela: "Elu", Ula: "Ulu", Hela: "Helu", Pola: "Polu", Lila: "Lilu", Mila: "Milu", Tola: "Tolu", Fela: "Felu", Jola: "Jolu", Wiola: "Wiolu", Mariola: "Mariolu", Lola: "Lolu", Marcela: "Marcelo",
  Ania: "Aniu", Hania: "Haniu", Frania: "Franiu", Sonia: "Soniu", Bronia: "Broniu", Genia: "Geniu", Stenia: "Steniu", Mania: "Maniu", Władzia: "Władziu", Tonia: "Toniu", Nela: "Nelu",
  Maciek: "Maćku", Grzesiek: "Grześku", Krzysiek: "Krzyśku", Jasiek: "Jaśku", Stasiek: "Staśku",
};
const FEMALE: [RegExp, string][] = [[/([sczśćź]|dz)ia$/, "$1iu"], [/cja$/, "cjo"], [/ja$/, "ju"], [/a$/, "o"]];
const MALE: [RegExp, string][] = [
  [/a$/, "o"], [/ek$/, "ku"], [/iec$/, "cu"], [/ł$/, "le"], [/([nmbpfws])$/, "$1ie"], [/d$/, "dzie"], [/t$/, "cie"], [/(?<!e)r$/, "rze"], [/er$/, "erze"],
  [/ś$/, "siu"], [/ń$/, "niu"], [/(sz|cz|rz|ch|[lkgjc])$/, "$1u"],
];
/** Wołacz imienia („Olu”, „Kubo”). null, gdy nie ma pewności: wtedy Luna nie używa imienia w zwrotach. */
export function vocative(name: string, gender: string | null | undefined): string | null {
  const n = name.trim();
  if (!/^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+$/.test(n)) return null;
  if (Object.hasOwn(IRREGULAR, n)) return IRREGULAR[n];
  if (gender !== "female" && gender !== "male") return null;
  // Imiona typu Antoni, Jerzy, Nicole, Noemi, Miriam w wołaczu się nie zmieniają.
  if (/[eiyou]$/.test(n) || (gender === "female" && !n.endsWith("a"))) return n;
  for (const [end, form] of gender === "female" ? FEMALE : MALE) if (end.test(n)) return n.replace(end, form);
  return null;
}
