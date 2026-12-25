import { api } from "./api.ts";

export const pushReady = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhone pozwala na powiadomienia tylko aplikacji dodanej do ekranu początkowego. */
export const needsInstall = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches;

const worker = async () => { await navigator.serviceWorker.register("/sw.js"); return navigator.serviceWorker.ready; };
export async function isPushOn() {
  if (!pushReady || Notification.permission !== "granted") return false;
  const r = await navigator.serviceWorker.getRegistration();
  return !!(await r?.pushManager.getSubscription());
}
export async function pushOn() {
  if (await Notification.requestPermission() !== "granted") throw new Error("Przeglądarka blokuje powiadomienia. Zezwól na nie w ustawieniach tej strony.");
  const { key } = await api<{ key: string }>("GET", "/push/key");
  const { pushManager } = await worker();
  const options = { userVisibleOnly: true, applicationServerKey: key };
  // Stara subskrypcja z innym kluczem blokuje nową.
  const sub = await pushManager.subscribe(options).catch(async () => { await (await pushManager.getSubscription())?.unsubscribe(); return pushManager.subscribe(options); });
  try { await api("PUT", "/push", sub.toJSON()); } catch (e) { await sub.unsubscribe(); throw e; }
}
/** Adres powiadomień tego urządzenia, żeby przy wylogowaniu pozostałych nie zamilkło też to. */
export const pushHere = async () => (pushReady ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.endpoint : undefined);
/** Wołane też przy wylogowaniu, żeby powiadomienia nie przychodziły na cudze urządzenie. */
export async function pushOff() {
  if (!pushReady) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await api("DELETE", "/push", { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
