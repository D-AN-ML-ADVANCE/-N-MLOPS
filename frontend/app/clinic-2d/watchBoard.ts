import { apiUrl } from '@/lib/api';

// One subscription for the entire map. A late HTTP response must never overwrite a newer frame.
export function watchBoard(accept: (data: unknown) => void, unavailable: () => void) {
  let stream: EventSource | undefined;
  let request: AbortController | undefined;
  let heartbeat = 0;
  let nextStream = 0;
  let streaming = false;
  function close() {
    stream?.close();
    stream = undefined;
    streaming = false;
    request?.abort();
    request = undefined;
    window.clearTimeout(heartbeat);
  }
  async function poll() {
    if (request || streaming || document.hidden || !navigator.onLine) return;
    const controller = request = new AbortController();
    try {
      const response = await fetch(apiUrl('/opds'), { cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
      if (!response.ok) throw new Error('Board unavailable');
      const rows = await response.json();
      if (controller === request && !streaming) accept(rows);
    } catch {
      if (controller === request && !streaming) unavailable();
    } finally {
      if (controller === request) request = undefined;
    }
  }
  function fallback() {
    stream?.close();
    stream = undefined;
    streaming = false;
    window.clearTimeout(heartbeat);
    nextStream = Date.now() + 30000;
    void poll();
  }
  function pulse() {
    window.clearTimeout(heartbeat);
    heartbeat = window.setTimeout(fallback, 8000);
  }
  function connect() {
    if (!navigator.onLine || document.hidden || stream || !window.EventSource || Date.now() < nextStream) return;
    try {
      const source = stream = new EventSource(apiUrl('/opds/stream'));
      pulse();
      source.onmessage = event => {
        if (source !== stream) return;
        try { accept(JSON.parse(event.data)); } catch { fallback(); return; }
        streaming = true;
        request?.abort();
        request = undefined;
        pulse();
      };
      source.addEventListener('pulse', () => { if (source === stream && streaming) pulse(); });
      source.onerror = () => { if (source === stream) fallback(); };
    } catch { fallback(); }
  }
  function resume() {
    close();
    if (!navigator.onLine) { unavailable(); return; }
    if (document.hidden) return;
    nextStream = 0;
    connect();
    if (!stream) void poll();
  }
  resume();
  const timer = window.setInterval(() => { connect(); void poll(); }, 4000);
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  window.addEventListener('offline', resume);
  return () => {
    close();
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('online', resume);
    window.removeEventListener('offline', resume);
  };
}
