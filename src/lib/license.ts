const HUB_ORIGIN = "https://workinwithai.com";
const ENTITLEMENTS_URL = `${HUB_ORIGIN}/api/entitlements/me`;
const CHECKOUT_URL = `${HUB_ORIGIN}/api/checkout`;
const XAI_KEY_STORAGE = "patchform-xai-key-v1";
const HUB_SESSION_STORAGE = "patchform-hub-session-v1";

export type LicensePlan = "none" | "lifetime" | "pass" | "preview";

export type LicenseStatus = {
  checking: boolean;
  entitled: boolean;
  signedIn: boolean;
  hasBundle: boolean;
  hasPatch: boolean;
  plan: LicensePlan;
  email: string | null;
  loginUrl: string;
  error: string | null;
};

export function isPaywallHost(hostname = globalThis.location?.hostname ?? ""): boolean {
  if (!hostname) return false;
  if (hostname === "patchform.vercel.app") return true;
  if (hostname === "patchform-release-forge.vercel.app") return true;
  if (hostname.endsWith(".workinwithai.com") && hostname.includes("patch")) return true;
  return hostname === "patchform.workinwithai.com";
}

export function returnToUrl(): string {
  try {
    if (isPaywallHost()) return `${globalThis.location.origin}/`;
  } catch {
    /* ignore */
  }
  return "https://patchform.vercel.app/";
}

export function hubLoginUrl(returnTo = returnToUrl()): string {
  const url = new URL(`${HUB_ORIGIN}/login`);
  url.searchParams.set("next", returnTo);
  return url.toString();
}

type HubSession = { token: string; expiresAt: number };

// The Hub hands over only its short-lived access token, never a refresh token.
// Consume the URL fragment before any network request; keep it in this tab only.
export function consumeHubSession(): HubSession | null {
  if (typeof window === "undefined") return null;
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  if (fragment.has("wwa_patch_access")) {
    const token = fragment.get("wwa_patch_access") || "";
    const expiresAt = Number(fragment.get("wwa_patch_expires"));
    fragment.delete("wwa_patch_access");
    fragment.delete("wwa_patch_expires");
    const rest = fragment.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + (rest ? "#" + rest : ""));
    try {
      window.sessionStorage.removeItem(HUB_SESSION_STORAGE);
      if (token && Number.isFinite(expiresAt) && expiresAt > Date.now() / 1000) {
        const session = { token, expiresAt };
        window.sessionStorage.setItem(HUB_SESSION_STORAGE, JSON.stringify(session));
        return session;
      }
    } catch { /* fail closed if storage is unavailable */ }
    return null;
  }
  try {
    const session = JSON.parse(window.sessionStorage.getItem(HUB_SESSION_STORAGE) || "null") as HubSession | null;
    if (session?.token && Number.isFinite(session.expiresAt) && session.expiresAt > Date.now() / 1000) return session;
    window.sessionStorage.removeItem(HUB_SESSION_STORAGE);
  } catch { /* no usable session */ }
  return null;
}

function hubRequestHeaders(session: HubSession | null, extra: Record<string, string> = {}) {
  return { Accept: "application/json", ...extra, ...(session ? { Authorization: "Bearer " + session.token } : {}) };
}

export function emptyLicense(partial?: Partial<LicenseStatus>): LicenseStatus {
  return {
    checking: false,
    entitled: false,
    signedIn: false,
    hasBundle: false,
    hasPatch: false,
    plan: "none",
    email: null,
    loginUrl: hubLoginUrl(),
    error: null,
    ...partial,
  };
}

function planFromPayload(payload: {
  hasBundle?: boolean;
  hasPatch?: boolean;
  products?: unknown;
}): LicensePlan {
  if (payload.hasBundle) return "pass";
  const products = Array.isArray(payload.products)
    ? payload.products.map((item) => String(item))
    : [];
  if (payload.hasPatch || products.includes("patch")) return "lifetime";
  return "none";
}

export async function fetchLicense(): Promise<LicenseStatus> {
  if (!isPaywallHost()) {
    return emptyLicense({ entitled: true, plan: "preview" });
  }

  try {
    const session = consumeHubSession();
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 6000);
    const res = await fetch(ENTITLEMENTS_URL, {
      method: "GET",
      credentials: session ? "omit" : "include",
      headers: hubRequestHeaders(session),
      signal: controller.signal,
    });
    globalThis.clearTimeout(timer);
    const payload = (await res.json().catch(() => null)) as {
      signedIn?: boolean;
      email?: string | null;
      hasBundle?: boolean;
      hasPatch?: boolean;
      products?: unknown;
      loginUrl?: string;
    } | null;
    if (!res.ok || !payload) return emptyLicense({ error: "Could not verify your WorkinWithAI account. Please try again." });
    if (session && !payload.signedIn) { try { window.sessionStorage.removeItem(HUB_SESSION_STORAGE); } catch { /* ignore */ } }

    const plan = planFromPayload(payload);
    const entitled = Boolean(payload.hasPatch || payload.hasBundle);
    return emptyLicense({
      signedIn: Boolean(payload.signedIn),
      entitled,
      hasBundle: Boolean(payload.hasBundle),
      hasPatch: Boolean(payload.hasPatch || entitled),
      plan: entitled ? plan : "none",
      email: payload.email ?? null,
      loginUrl: hubLoginUrl(),
    });
  } catch {
    return emptyLicense({ error: "Could not reach the Forge account." });
  }
}

export async function startCheckout(lookupKey: "patch-lifetime" | "forge-pass-monthly") {
  const returnTo = returnToUrl();
  try {
    const session = consumeHubSession();
    const res = await fetch(CHECKOUT_URL, {
      method: "POST",
      credentials: session ? "omit" : "include",
      headers: hubRequestHeaders(session, { "Content-Type": "application/json" }),
      body: JSON.stringify({ lookupKey, returnTo }),
    });
    const payload = (await res.json().catch(() => null)) as {
      url?: string;
      loginUrl?: string;
      error?: string;
    } | null;
    if (res.status === 401) {
      globalThis.location.href = hubLoginUrl(returnTo);
      return;
    }
    if (payload?.url) {
      globalThis.location.href = payload.url;
      return;
    }
    throw new Error(payload?.error || "Checkout could not start. Please try again.");
  } catch (error) {
    throw error instanceof Error ? error : new Error("Checkout could not start. Please try again.");
  }
}

export function readUserApiKey(): string {
  try {
    return localStorage.getItem(XAI_KEY_STORAGE) ?? "";
  } catch {
    return "";
  }
}

export function writeUserApiKey(value: string) {
  try {
    const trimmed = value.trim();
    if (trimmed) localStorage.setItem(XAI_KEY_STORAGE, trimmed);
    else localStorage.removeItem(XAI_KEY_STORAGE);
  } catch {
    /* ignore quota */
  }
}

export function looksLikeXaiKey(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith("xai-") && trimmed.length >= 20;
}
