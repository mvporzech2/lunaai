import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "./db.ts";
import { PROD } from "./config.ts";

/** Zamienia błąd połączenia na wskazówkę, co poprawić. Nie wypisuje adresu, bo zawiera hasło. */
function advice(e: unknown): string {
  const text = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (/auth|bad credentials/i.test(text)) return "Zły użytkownik lub hasło w MONGODB_URI. To użytkownik bazy z „Database & Network Access”, nie hasło do strony Atlas.";
  if (/ENOTFOUND|querySrv|EREFUSED|ENODATA/i.test(text)) return "Nie znaleziono serwera. Skopiuj MONGODB_URI jeszcze raz z przycisku Connect w Atlas.";
  if (/Invalid scheme|Invalid connection|URI|Unescaped|percent/i.test(text)) return "MONGODB_URI ma zły format. Znaki specjalne w haśle trzeba zakodować, np. @ jako %40.";
  if (/ServerSelection|timed out|ECONNREFUSED|SSL|TLS/i.test(text)) return "Baza nie odpowiada. W Atlas sprawdź IP Access List (czy jest tam Twój adres IP) i czy klaster nie jest wstrzymany.";
  return "Nie udało się połączyć z MongoDB.";
}

export async function openDatabase() {
  const uri = process.env.MONGODB_URI;
  try {
    if (uri) { await connect(uri); console.log("Połączono z MongoDB."); return; }
    if (PROD) throw new Error("Brak MONGODB_URI w pliku .env.");
    // Bez adresu bazy uruchamiamy prawdziwe MongoDB lokalnie, żeby dało się od razu pracować.
    console.log("Brak MONGODB_URI: uruchamiam lokalną bazę w data/mongo (za pierwszym razem pobiera MongoDB).");
    const dbPath = resolve("data/mongo");
    mkdirSync(dbPath, { recursive: true });
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    const local = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: "wiredTiger" } });
    await connect(local.getUri());
  } catch (e) {
    console.error(`\n${uri ? advice(e) : e instanceof Error ? e.message : e}\nPoradnik: MONGODB.md\n`);
    process.exit(1);
  }
}
