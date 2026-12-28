import { GoogleError } from "../errors";
import { config } from "./config";
import { loadScript } from "./load-script";

const SCOPE = "https://www.googleapis.com/auth/drive.file";

/** "expired" means there was a session: keep what is on screen and ask to sign in again. */
export type AuthStatus = "signed-out" | "expired" | "signed-in";

// The token lives only in this variable, so closing or reloading the page forgets it.
let token: { value: string; expiresAt: number } | null = null;
let status: AuthStatus = "signed-out";
let chooseAccount = false;
const listeners = new Set<() => void>();

function set(next: AuthStatus, nextToken: typeof token = null) {
  status = next;
  token = nextToken;
  listeners.forEach((listener) => listener());
}

export const auth = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getStatus: () => status,
};

export function getToken(): string {
  if (token && Date.now() < token.expiresAt) return token.value;
  if (status === "signed-in") set("expired");
  throw new GoogleError("signed-out", "Your Google sign-in has expired. Sign in again to carry on.");
}

/** Called when Google refuses a token that looked fine. A newer token is left alone. */
export function tokenRefused(value: string) {
  if (token?.value === value) set("expired");
}

export function signOut() {
  chooseAccount = true;
  set("signed-out");
}

/** Loads Google's library ahead of time, because `signIn` must open its window during a click. */
export const loadSignIn = () => loadScript("https://accounts.google.com/gsi/client");

const PROBLEMS: Record<string, string> = {
  access_denied: "Even Up needs your permission to use its own files in Google Drive. Sign in again and allow access.",
  popup_failed_to_open: "Your browser blocked Google's sign-in window. Allow pop-ups for this site, then try again.",
  popup_closed: "Google's sign-in window closed before you finished. Try again.",
};

/** Must be called directly from a click, or browsers block the window. */
export function signIn(): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = (code: string) =>
      reject(new GoogleError("signed-out", PROBLEMS[code] ?? "Google sign-in didn't work. Try again."));
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) return fail("not_loaded");
    oauth2
      .initTokenClient({
        client_id: config.clientId,
        scope: SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) return fail(response.error ?? "");
          if (!oauth2.hasGrantedAllScopes(response, SCOPE)) return fail("access_denied");
          chooseAccount = false;
          // Stop a minute early, so that a save doesn't start with a token about to expire.
          const lifetime = (Number(response.expires_in) - 60) * 1000;
          set("signed-in", { value: response.access_token, expiresAt: Date.now() + lifetime });
          resolve();
        },
        error_callback: (error) => fail(error.type),
      })
      .requestAccessToken({ prompt: chooseAccount ? "select_account" : "" });
  });
}
