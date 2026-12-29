import { getApps, initializeApp } from "firebase/app";
import { initializeAuth, inMemoryPersistence, RecaptchaVerifier, signInWithPhoneNumber, signOut } from "firebase/auth";

export type PhoneConfig = { apiKey: string; projectId: string; authDomain: string; appId: string; prefixes: string[] };

export async function sendFirebase(config: PhoneConfig, phone: string, locale: string, node: HTMLElement, signal: AbortSignal) {
  const { apiKey, projectId, authDomain, appId } = config;
  const app = getApps().find(a => a.name === projectId) ?? initializeApp({ apiKey, projectId, authDomain, appId }, projectId);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  auth.languageCode = locale === "zh" ? "zh-CN" : locale;
  signal.throwIfAborted();
  const host = document.createElement("div");
  node.replaceChildren(host);
  const verifier = new RecaptchaVerifier(auth, host, { size: "invisible" });
  const clear = () => { verifier.clear(); host.remove(); };
  signal.addEventListener("abort", clear, { once: true });
  try {
    const confirmation = await signInWithPhoneNumber(auth, phone.startsWith("+") ? phone : "+91" + phone, verifier);
    let token: string | undefined;
    return async (code: string) => {
      if (!token) {
        const { user } = await confirmation.confirm(code);
        try { token = await user.getIdToken(); } finally { await signOut(auth); }
      }
      return token;
    };
  } finally {
    signal.removeEventListener("abort", clear);
    if (!signal.aborted) clear();
  }
}
