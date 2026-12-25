import { createHash } from "node:crypto";

export const PROD = process.env.NODE_ENV === "production" || !!process.env.VERCEL;
// Na Vercel bez APP_URL bierzemy adres nadany przez Vercel.
const vercelHost = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const vercelUrl = vercelHost && `https://${vercelHost}`;
export const APP_URL = (process.env.APP_URL || vercelUrl || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");

/** Skrót SHA-256 adresu administratora. Repozytorium jest publiczne, więc samego adresu tu nie ma. ADMIN_EMAIL go zastępuje, np. w testach. */
export const ADMIN = process.env.ADMIN_EMAIL ? createHash("sha256").update(process.env.ADMIN_EMAIL.trim().toLowerCase()).digest("hex") : "96c023090d27a0cf66ab2a40023766c19346448e7f3ce4e717215d99aaae01a4";

export const AI_MODEL = process.env.AI_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";
export const AI_URL = process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
/** Publiczne API NVIDIA jest próbne: regulamin zakazuje produkcji oraz danych osobowych i zdrowotnych. */
export const AI_TRIAL = new URL(AI_URL).hostname === "integrate.api.nvidia.com";
