import type { ChatAction, SupportKind } from "../shared/types.ts";
import type { Mode } from "../shared/modes.ts";
import type { Block } from "../shared/admin.ts";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const request = async (method: string, path: string, body?: unknown, signal?: AbortSignal) => {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method, signal, headers: { "x-today": today(), "x-zone": Intl.DateTimeFormat().resolvedOptions().timeZone ?? "", ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new ApiError("Brak połączenia. Sprawdź internet i spróbuj ponownie.", 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    if (res.status === 423) dispatchEvent(new Event("luna-lock"));
    if (data?.blocked) dispatchEvent(new CustomEvent<Block>("luna-blocked", { detail: data.blocked }));
    throw new ApiError(data?.error ?? "Coś poszło nie tak. Spróbuj ponownie.", res.status);
  }
  return res;
};
export const api = async <T>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> =>
  (await request(method, path, body)).json();

export type ChatEvent =
  | { type: "start"; data: { conversationId: string; photo?: string } } | { type: "text" | "fix"; data: string } | { type: "action"; data: ChatAction }
  | { type: "support"; data: SupportKind } | { type: "done"; /** Numer zapisanej odpowiedzi. */ data: string | null } | { type: "error"; data: string };

export type SendExtra = { photo?: string; mode?: Mode; /** Zdjęcie zadania. */ task?: boolean; voice?: boolean };
export async function streamChat(conversationId: string | null, text: string, extra: SendExtra, signal: AbortSignal, on: (e: ChatEvent) => void) {
  const res = await request("POST", "/chat", { conversationId, text, ...extra }, signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "", finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop()!;
    for (const p of parts) {
      const event = JSON.parse(p.slice(6)) as ChatEvent;
      if (event.type === "done" || event.type === "error") finished = true;
      on(event);
    }
  }
  if (!finished) throw new ApiError("Połączenie zostało przerwane. Spróbuj ponownie.", 0);
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Coś poszło nie tak.");
