// Wejście dla Vercel: całe API działa jako jedna funkcja. Lokalnie uruchamia się server/index.ts.
import type { IncomingMessage, ServerResponse } from "node:http";
import { attachDatabasePool } from "@vercel/functions";
import { app } from "../server/app.ts";
import { connect } from "../server/db.ts";

let ready: Promise<unknown> | undefined;
function openOnce() {
  const uri = process.env.MONGODB_URI;
  if (!uri) return Promise.reject(new Error("Brak MONGODB_URI w ustawieniach Vercel."));
  // Jedno połączenie na instancję; po błędzie następne żądanie próbuje od nowa.
  return (ready ??= connect(uri, undefined, { maxIdleTimeMS: 5000, onClient: attachDatabasePool }).catch((e) => { ready = undefined; throw e; }));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try { await openOnce(); }
  catch (e) {
    // Adres bazy zawiera hasło, więc do logów trafia tylko rodzaj błędu.
    console.error("MongoDB:", e instanceof Error ? e.name : "błąd", process.env.MONGODB_URI ? "(sprawdź MONGODB_URI i IP Access List w Atlas)" : "(brak MONGODB_URI w ustawieniach Vercel)");
    res.writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error: "Baza danych chwilowo nie odpowiada. Spróbuj ponownie za moment." }));
    return;
  }
  app(req, res);
}
