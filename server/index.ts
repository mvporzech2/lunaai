import express from "express";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { app } from "./app.ts";
import { AI_TRIAL, APP_URL, PROD } from "./config.ts";
import { openDatabase } from "./mongo.ts";

import { sendReminders } from "./push.ts";
import { resume } from "./learn.ts";

const PORT = Number(process.env.PORT || 3000);
await openDatabase();
if (AI_TRIAL) console.warn("Uwaga: to próbne API NVIDIA. Regulamin pozwala tylko na testy i zakazuje danych osobowych i zdrowotnych, więc pisz wyłącznie zmyślone rzeczy.");
const server = createServer(app);
if (PROD) {
  const dist = resolve("dist");
  // Te same nagłówki bezpieczeństwa, które na Vercel ustawia vercel.json.
  const { headers } = JSON.parse(readFileSync(resolve("vercel.json"), "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const shared = Object.fromEntries(headers.find((h) => h.source === "/(.*)")!.headers.map((h) => [h.key, h.value]));
  app.use((_req, res, next) => { res.set(shared); next(); });
  // Pliki z /assets mają w nazwie skrót zawartości, więc przeglądarka może je trzymać na stałe.
  app.use("/assets", express.static(resolve(dist, "assets"), { index: false, immutable: true, maxAge: "1y" }));
  app.use(express.static(dist, { index: false, maxAge: "1h" }));
  app.use((_req, res) => { res.sendFile(resolve(dist, "index.html")); });
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });
  app.use(vite.middlewares);
}
// Na zwykłym serwerze sami pilnujemy pory powiadomień; na Vercel robi to cron z vercel.json.
setInterval(() => { sendReminders().catch((e) => console.error("Powiadomienia:", e instanceof Error ? e.name : "błąd")); }, 10 * 60_000).unref();
// Kursy przerwane przez restart serwera wracają same.
setInterval(() => { resume().catch((e) => console.error("Nauka:", e instanceof Error ? e.name : "błąd")); }, 60_000).unref();
// Lokalnie nasłuchujemy tylko na tym komputerze, bo działa konto testowe.
server.listen(PORT, PROD ? process.env.HOST || "0.0.0.0" : "127.0.0.1", () => console.log(`Luna działa: ${APP_URL}`));
