import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response, Router } from "express";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { blockOf, createSession, deleteSession, openSession, upsertUser, type SessionDoc, type User } from "./db.ts";
import { APP_URL, PROD } from "./config.ts";

const DEV_LOGIN = !PROD && process.env.DEV_LOGIN === "1";
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
const googleReady = !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
const google = () => new OAuth2Client({
  clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, redirectUri: `${APP_URL}/api/auth/google/callback`,
});
const SESSION_MS = 30 * 86_400_000;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const cookies = (req: Request): Record<string, string> =>
  Object.fromEntries((req.headers.cookie ?? "").split(";").map((c) => c.trim().split("=", 2)).filter((c) => c.length === 2));
const cookieOpts = { httpOnly: true, sameSite: "lax", secure: APP_URL.startsWith("https://"), path: "/" } as const;

declare global {
  namespace Express { interface Request { user: User; session: SessionDoc } }
}

export async function requireUser(req: Request, res: Response, next: NextFunction) {
  const token = cookies(req).luna_session;
  const found = token && await openSession(hash(token));
  if (!found) { res.status(401).json({ error: "Zaloguj się ponownie." }); return; }
  const block = blockOf(found.user);
  if (block) { res.status(403).json({ error: "To konto jest zablokowane.", blocked: block }); return; }
  Object.assign(req, found);
  next();
}

/** Ciasteczko może podesłać każdy, więc zepsuty zapis nie może wywrócić serwera. */
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return ""; } };

async function logIn(req: Request, res: Response, user: User) {
  // Poprzednia sesja z tej przeglądarki przestaje działać, zamiast czekać 30 dni na wygaśnięcie.
  const old = cookies(req).luna_session;
  if (old) await deleteSession(hash(old));
  const token = randomBytes(32).toString("base64url");
  await createSession(hash(token), user._id, Date.now() + SESSION_MS);
  res.cookie("luna_session", token, { ...cookieOpts, maxAge: SESSION_MS });
}

export function authRoutes(r: Router) {
  r.get("/auth/options", (_req, res) => { res.json({ google: googleReady, dev: DEV_LOGIN }); });

  r.get("/auth/google", async (_req, res) => {
    if (!googleReady) { res.redirect("/?blad=google-brak"); return; }
    const client = google();
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const state = randomBytes(24).toString("base64url");
    res.cookie("luna_oauth", `${state}.${codeVerifier}`, { ...cookieOpts, maxAge: 600_000 });
    res.redirect(client.generateAuthUrl({
      scope: ["openid", "email", "profile"], state, prompt: "select_account",
      code_challenge: codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    }));
  });

  r.get("/auth/google/callback", async (req, res) => {
    // Weryfikator PKCE może zawierać kropki, więc dzielimy tylko na pierwszej.
    const saved = decode(cookies(req).luna_oauth ?? "");
    const dot = saved.indexOf(".");
    const state = Buffer.from(saved.slice(0, Math.max(dot, 0)));
    const given = Buffer.from(String(req.query.state ?? ""));
    res.clearCookie("luna_oauth", cookieOpts);
    const ok = googleReady && state.length > 0 && state.length === given.length && timingSafeEqual(state, given) && typeof req.query.code === "string";
    if (!ok) { res.redirect("/?blad=google"); return; }
    try {
      const client = google();
      const { tokens } = await client.getToken({ code: req.query.code as string, codeVerifier: saved.slice(dot + 1) });
      const payload = (await client.verifyIdToken({ idToken: tokens.id_token!, audience: GOOGLE_CLIENT_ID })).getPayload()!;
      // Na ten adres idzie link do nowego PIN-u, więc bierzemy tylko potwierdzony.
      await logIn(req, res, await upsertUser(payload.sub, payload.email_verified ? payload.email ?? "" : "", payload.picture ?? null, payload.given_name ?? ""));
      res.redirect("/");
    } catch (e) {
      console.error("Logowanie Google nie powiodło się:", e instanceof Error ? e.message : e);
      res.redirect("/?blad=google");
    }
  });

  r.post("/auth/dev", async (req, res) => {
    if (!DEV_LOGIN) { res.status(404).json({ error: "Niedostępne." }); return; }
    await logIn(req, res, await upsertUser("dev:tester", "tester@localhost", null, ""));
    res.json({ ok: true });
  });

  r.post("/auth/logout", async (req, res) => {
    const token = cookies(req).luna_session;
    if (token) await deleteSession(hash(token));
    res.clearCookie("luna_session", cookieOpts);
    res.json({ ok: true });
  });
}
