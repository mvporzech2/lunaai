import { test } from "node:test";
import assert from "node:assert/strict";
import { asksWho, guard, ownWords, WHO } from "../server/tozsamosc.ts";

test("Luna nie przedstawia się jako model innej firmy", () => {
  for (const s of ["Jestem modelem Nemotron firmy NVIDIA.", "Jestem Nemotron 3.5 Super.", "Działam na modelu Nemotron od NVIDIA.", "Stworzyła mnie NVIDIA.", "NVIDIA stworzyła mnie w 2026 roku.",
    "Mój model to ChatGPT.", "Jestem asystentką stworzoną przez OpenAI.", "I'm a language model created by NVIDIA.", "I am ChatGPT.", "Szczerze? Pod nazwą Luna jestem sztuczną inteligencją opartą na Llama."])
    assert.equal(ownWords(s).includes(WHO), true, s);
  assert.equal(ownWords("Hej! Jestem modelem NVIDIA. Stworzyła mnie NVIDIA. Co u Ciebie?"), `Hej! ${WHO}  Co u Ciebie?`);
  assert.equal(ownWords("Na modelu Nemotron firmy NVIDIA.", asksWho("Na jakim modelu działasz?")), WHO);
});
test("zwykłe rozmowy o firmach zostają bez zmian", () => {
  for (const s of ["NVIDIA robi karty graficzne, a ich akcje mocno urosły.", "Jestem pewna, że karta NVIDIA wystarczy do tej gry.", "Napisz tak: „Jestem programistą w Google i szukam zmian”.", "Google i OpenAI to dwie różne firmy.\n\nObie robią modele AI.", WHO])
    assert.equal(ownWords(s, asksWho("Jaką kartę graficzną kupić?")), s);
  assert.equal(asksWho("Jaką kartę graficzną NVIDIA kupić?"), false);
  for (const s of ["Kto cię stworzył?", "jaki to model, na czym działasz", "Czy jesteś od nvidia?", "who made you"]) assert.equal(asksWho(s), true, s);
});
test("filtr działa też wtedy, gdy tekst przychodzi po kawałku", () => {
  let out = "";
  const g = guard((s) => { out += s; assert.doesNotMatch(out, /nemotron|nvidia/i); });
  for (const c of "Hej, miło Cię widzieć. Jestem modelem Nemotron 3.5 firmy NVIDIA. Lubię pytania!") g.push(c);
  g.end();
  assert.equal(out, `Hej, miło Cię widzieć. ${WHO} Lubię pytania!`);
});
