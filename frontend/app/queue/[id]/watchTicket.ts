import { apiUrl } from "@/lib/api";

// Native EventSource has no bearer-header option. Never put the token in a URL.
export async function watchTicket(id: string, token: string, signal: AbortSignal, refresh: () => void) {
  while (!signal.aborted) {
    const response = await fetch(apiUrl(`/patients/${id}/updates`), {
      signal, cache: "no-store", redirect: "error",
      headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
    });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("text/event-stream") || !response.body) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    const opened = performance.now();
    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        const frames = (pending + value).split(/\r?\n\r?\n/);
        pending = frames.pop() ?? "";
        if (pending.length > 1024) return;
        if (frames.includes("data: refresh") && !signal.aborted) refresh();
      }
    } finally { await reader.cancel(); }
    // Short or failed streams leave the normal 5-second fallback in charge.
    if (performance.now() - opened < 90000) return;
  }
}
