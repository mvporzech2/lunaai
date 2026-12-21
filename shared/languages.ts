// Kursy językowe. Wspólny układ działów, a ćwiczenia powstają z tych słów i zdań za każdym razem od nowa.
import { shuffle, type Exercise } from "./learn.ts";

export const LANGUAGES = {
  en: { name: "Angielski", how: "po angielsku", color: "#3f7fd6" }, de: { name: "Niemiecki", how: "po niemiecku", color: "#b97a10" },
  es: { name: "Hiszpański", how: "po hiszpańsku", color: "#d8473b" }, fr: { name: "Francuski", how: "po francusku", color: "#7a5bd0" },
  it: { name: "Włoski", how: "po włosku", color: "#2f8a62" },
} as const;
export type Lang = keyof typeof LANGUAGES;
const ORDER: Lang[] = ["en", "de", "es", "fr", "it"];

// Każdy wiersz: polski | angielski | niemiecki | hiszpański | francuski | włoski. Po pustej linii idą całe zdania.
const DATA: [string, string][] = [
  ["Pierwsze słowa", `cześć (na powitanie)|hello|hallo|hola|salut|ciao
dziękuję|thank you|danke|gracias|merci|grazie
proszę (gdy o coś prosisz)|please|bitte|por favor|s'il te plaît|per favore
tak|yes|ja|sí|oui|sì
nie|no|nein|no|non|no
do widzenia|goodbye|auf Wiedersehen|adiós|au revoir|arrivederci

Mam na imię Ala.|My name is Ala.|Ich heiße Ala.|Me llamo Ala.|Je m'appelle Ala.|Mi chiamo Ala.
Jak się masz?|How are you?|Wie geht es dir?|¿Cómo estás?|Comment vas-tu ?|Come stai?
Jestem z Polski.|I am from Poland.|Ich komme aus Polen.|Soy de Polonia.|Je viens de Pologne.|Vengo dalla Polonia.`],
  ["Jedzenie i picie", `woda|water|das Wasser|el agua|l'eau|l'acqua
chleb|bread|das Brot|el pan|le pain|il pane
jabłko|apple|der Apfel|la manzana|la pomme|la mela
kawa|coffee|der Kaffee|el café|le café|il caffè
mleko|milk|die Milch|la leche|le lait|il latte
ser|cheese|der Käse|el queso|le fromage|il formaggio

Piję wodę.|I drink water.|Ich trinke Wasser.|Bebo agua.|Je bois de l'eau.|Bevo acqua.
Lubię kawę.|I like coffee.|Ich mag Kaffee.|Me gusta el café.|J'aime le café.|Mi piace il caffè.
Poproszę herbatę.|A tea, please.|Einen Tee, bitte.|Un té, por favor.|Un thé, s'il vous plaît.|Un tè, per favore.`],
  ["Rodzina i ludzie", `mama|mum|die Mama|la mamá|la maman|la mamma
tata|dad|der Papa|el papá|le papa|il papà
siostra|sister|die Schwester|la hermana|la sœur|la sorella
brat|brother|der Bruder|el hermano|le frère|il fratello
przyjaciel|friend|der Freund|el amigo|l'ami|l'amico
dziecko|child|das Kind|el niño|l'enfant|il bambino

To jest moja siostra.|This is my sister.|Das ist meine Schwester.|Esta es mi hermana.|C'est ma sœur.|Questa è mia sorella.
Mam brata.|I have a brother.|Ich habe einen Bruder.|Tengo un hermano.|J'ai un frère.|Ho un fratello.
Moja mama jest w domu.|My mum is at home.|Meine Mama ist zu Hause.|Mi mamá está en casa.|Ma maman est à la maison.|Mia mamma è a casa.`],
  ["Dom i zwierzęta", `dom|house|das Haus|la casa|la maison|la casa
drzwi|door|die Tür|la puerta|la porte|la porta
okno|window|das Fenster|la ventana|la fenêtre|la finestra
pies|dog|der Hund|el perro|le chien|il cane
kot|cat|die Katze|el gato|le chat|il gatto
łóżko|bed|das Bett|la cama|le lit|il letto

Mój dom jest mały.|My house is small.|Mein Haus ist klein.|Mi casa es pequeña.|Ma maison est petite.|La mia casa è piccola.
Pies śpi.|The dog is sleeping.|Der Hund schläft.|El perro duerme.|Le chien dort.|Il cane dorme.
Mam dwa koty.|I have two cats.|Ich habe zwei Katzen.|Tengo dos gatos.|J'ai deux chats.|Ho due gatti.`],
  ["Szkoła i nauka", `książka|book|das Buch|el libro|le livre|il libro
szkoła|school|die Schule|la escuela|l'école|la scuola
nauczyciel|teacher|der Lehrer|el profesor|le professeur|l'insegnante
długopis|pen|der Kugelschreiber|el bolígrafo|le stylo|la penna
pytanie|question|die Frage|la pregunta|la question|la domanda
słowo|word|das Wort|la palabra|le mot|la parola

Czytam książkę.|I am reading a book.|Ich lese ein Buch.|Leo un libro.|Je lis un livre.|Leggo un libro.
Nie rozumiem.|I do not understand.|Ich verstehe nicht.|No entiendo.|Je ne comprends pas.|Non capisco.
Uczę się polskiego.|I am learning Polish.|Ich lerne Polnisch.|Aprendo polaco.|J'apprends le polonais.|Imparo il polacco.`],
  ["Miasto i podróż", `pociąg|train|der Zug|el tren|le train|il treno
bilet|ticket|die Fahrkarte|el billete|le billet|il biglietto
ulica|street|die Straße|la calle|la rue|la strada
sklep|shop|der Laden|la tienda|le magasin|il negozio
lotnisko|airport|der Flughafen|el aeropuerto|l'aéroport|l'aeroporto
morze|sea|das Meer|el mar|la mer|il mare

Gdzie jest dworzec?|Where is the station?|Wo ist der Bahnhof?|¿Dónde está la estación?|Où est la gare ?|Dov'è la stazione?
Ile to kosztuje?|How much is it?|Wie viel kostet das?|¿Cuánto cuesta?|Combien ça coûte ?|Quanto costa?
Jadę do Warszawy.|I am going to Warsaw.|Ich fahre nach Warschau.|Voy a Varsovia.|Je vais à Varsovie.|Vado a Varsavia.`],
  ["Czas i pogoda", `dzisiaj|today|heute|hoy|aujourd'hui|oggi
jutro|tomorrow|morgen|mañana|demain|domani
wczoraj|yesterday|gestern|ayer|hier|ieri
słońce|sun|die Sonne|el sol|le soleil|il sole
deszcz|rain|der Regen|la lluvia|la pluie|la pioggia
noc|night|die Nacht|la noche|la nuit|la notte

Dzisiaj jest zimno.|Today it is cold.|Heute ist es kalt.|Hoy hace frío.|Aujourd'hui, il fait froid.|Oggi fa freddo.
Jutro mam czas.|Tomorrow I have time.|Morgen habe ich Zeit.|Mañana tengo tiempo.|Demain, j'ai le temps.|Domani ho tempo.
Która jest godzina?|What time is it?|Wie spät ist es?|¿Qué hora es?|Quelle heure est-il ?|Che ore sono?`],
  ["Uczucia i plany", `miłość|love|die Liebe|el amor|l'amour|l'amore
szczęście|happiness|das Glück|la felicidad|le bonheur|la felicità
marzenie|dream|der Traum|el sueño|le rêve|il sogno
strach|fear|die Angst|el miedo|la peur|la paura
spokój|calm|die Ruhe|la calma|le calme|la calma
uśmiech|smile|das Lächeln|la sonrisa|le sourire|il sorriso

Kocham cię.|I love you.|Ich liebe dich.|Te quiero.|Je t'aime.|Ti amo.
Chcę spać.|I want to sleep.|Ich will schlafen.|Quiero dormir.|Je veux dormir.|Voglio dormire.
Wszystko będzie dobrze.|Everything will be fine.|Alles wird gut.|Todo irá bien.|Tout ira bien.|Andrà tutto bene.`],
];

type Pair = { pl: string; to: string };
const parsed = DATA.map(([title, text]) => {
  const [words, lines] = text.split("\n\n").map((part) => part.split("\n").map((row) => row.split("|")));
  return { title, words, lines };
});
const column = (rows: string[][], lang: Lang): Pair[] => rows.map((r) => ({ pl: r[0], to: r[ORDER.indexOf(lang) + 1] }));
export const UNITS = parsed.map((u, i) => ({ title: u.title, lessons: ["Nowe słowa", "Całe zdania", "Powtórka"].map((title, k) => ({ id: `${i}-${k}`, title })) }));
export const languageCards = (lang: Lang, unit: number) => [...column(parsed[unit].words, lang), ...column(parsed[unit].lines, lang)].map((p) => ({ front: p.to, back: p.pl }));

const chunks = (s: string) => s.replace(/ (?=[?!])/g, "\u00a0").split(" ");
/** Układa lekcję. Losowe odpowiedzi i kolejność sprawiają, że powtórka nie jest odklepywaniem. */
export function languageLesson(lang: Lang, unit: number, lesson: number, random = Math.random): Exercise[] {
  const words = column(parsed[unit].words, lang), lines = column(parsed[unit].lines, lang), pick = <T>(l: T[], n: number) => shuffle(l, random).slice(0, n);
  const pool = parsed.flatMap((u) => column(u.words, lang)), allLines = parsed.flatMap((u) => column(u.lines, lang));
  const choose = (p: Pair, side: "pl" | "to", list: Pair[]): Exercise => {
    // Dwa polskie słowa mogą mieć jedno tłumaczenie, a ono nie może trafić do błędnych odpowiedzi.
    const wrong = [...new Set(list.filter((x) => x.pl !== p.pl && x.to !== p.to).map((x) => x[side]))];
    const options = shuffle([p[side], ...pick(wrong, 3)], random);
    return { type: "choice", q: side === "to" ? `Jak powiesz „${p.pl}”?` : `Co znaczy „${p.to}”?`, options, answer: options.indexOf(p[side]), why: `${p.to} = ${p.pl}` };
  };
  const match = (list: Pair[]): Exercise => ({ type: "match", q: "Połącz w pary", pairs: list.map((p) => [p.to, p.pl]) });
  const order = (p: Pair): Exercise => {
    const own = chunks(p.to), extra = pick(allLines.flatMap((l) => chunks(l.to)).filter((w) => !own.includes(w) && !/[.?!¿,]/.test(w)), 2);
    return { type: "order", q: p.pl, words: own, extra, why: p.to };
  };
  const write = (p: Pair): Exercise => ({
    type: "write", q: `Napisz ${LANGUAGES[lang].how}: ${p.pl}`, why: p.to,
    answers: [p.to, ...(lang !== "en" && /^(der|die|das|el|la|le|il) /.test(p.to) ? [p.to.replace(/^\S+ /, "")] : []), ...(/^l'/.test(p.to) ? [p.to.slice(2)] : [])],
  });
  if (lesson === 0) {
    const [a, b, c, d, e, f] = shuffle(words, random);
    return [choose(a, "to", words), choose(b, "to", words), choose(c, "pl", words), match([a, b, c, d]), choose(d, "pl", words), choose(e, "to", words), choose(f, "pl", words), write(a)];
  }
  if (lesson === 1) {
    const [a, b, c] = shuffle(lines, random), w = shuffle(words, random);
    return [choose(a, "pl", allLines), order(a), choose(w[0], "to", pool), order(b), choose(c, "to", allLines), order(c), write(w[1])];
  }
  const old = pick(parsed.slice(0, unit + 1).flatMap((u) => column(u.words, lang)), 5), l = shuffle(lines, random), two = old.slice(0, 2);
  const four = [...two, ...pick(words.filter((w) => !two.some((o) => o.pl === w.pl || o.to === w.to)), 2)];
  const first = new Set(four.map((p) => p.to)).size === 4 ? four : words.slice(0, 4);
  return [match(first), write(old[2]), order(l[0]), choose(old[3], "pl", pool), write(old[4]), order(l[1]), choose(l[2], "to", allLines)];
}
