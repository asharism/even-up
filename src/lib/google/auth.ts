import { recall, remember } from "../device";
import { GoogleError } from "../errors";
import { config } from "./config";
import { keepToken, keptToken, rememberSignOut, type Token } from "./kept-token";
import { loadScript } from "./load-script";

const SCOPE = "https://www.googleapis.com/auth/drive.file";

/** "expired" means there was a session: keep what is on screen and ask to sign in again. */
export type AuthStatus = "signed-out" | "expired" | "signed-in";

let token = keptToken(SCOPE);
let status: AuthStatus = token ? "signed-in" : "signed-out";
/** Goes up when what is on screen stops belonging to whoever is signed in. */
let session = 0;
const listeners = new Set<() => void>();

function set(next: AuthStatus, nextToken: Token | null = null) {
  status = next;
  token = nextToken;
  keepToken(token, SCOPE);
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
  getSession: () => session,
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

/** Kept on the device, so that the next person is asked which account to use even after a reload. */
const CHOOSE_ACCOUNT = "choose-account";

function endSession() {
  session++;
  set("signed-out");
}

// Each tab has its own token, so the others must be told. Some browsers refuse this when cookies are
// blocked; signing out then reaches only this tab.
let otherTabs: BroadcastChannel | undefined;
if (typeof window !== "undefined") {
  try {
    otherTabs = new BroadcastChannel("even-up");
    otherTabs.onmessage = ({ data }) => {
      if (data === "signed-out" && status !== "signed-out") endSession();
    };
  } catch {}
}

/** Signs out this tab only: another one may hold a form that is being filled in. */
export function changeAccount() {
  remember(CHOOSE_ACCOUNT, "yes");
  endSession();
}

export function signOut() {
  rememberSignOut();
  changeAccount();
  otherTabs?.postMessage("signed-out");
}

/**
 * For work that takes several requests. The result throws once someone else may be signed in, so that
 * what one person started is never written by another. Call it right before each write after the first request.
 */
export function sameSession(): () => void {
  const started = session;
  return () => {
    if (session !== started) throw new GoogleError("signed-out", "You signed out before this was finished, so it was stopped.");
  };
}

/** Loads Google's library ahead of time, because `signIn` must open its window during a click. */
export const loadSignIn = () => loadScript("https://accounts.google.com/gsi/client");

const PROBLEMS: Record<string, string> = {
  access_denied: "Even Up needs your permission to use its own files in Google Drive. Sign in again and allow access.",
  popup_failed_to_open: "Your browser blocked Google's sign-in window. Allow pop-ups for this site, then try again.",
  popup_closed: "Google's sign-in window closed before you finished. Try again.",
};

/**
 * Must be called directly from a click, or browsers block the window. After a session expired, the page is
 * kept only if `isSamePerson` says the new token is for the same account. Resolves to false if it isn't.
 */
export function signIn(isSamePerson: (token: string) => Promise<boolean>): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const fail = (code: string) =>
      reject(new GoogleError("signed-out", PROBLEMS[code] ?? "Google sign-in didn't work. Try again."));
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) return fail("not_loaded");
    oauth2
      .initTokenClient({
        client_id: config.clientId,
        scope: SCOPE,
        callback: async (response) => {
          if (response.error || !response.access_token) return fail(response.error ?? "");
          if (!oauth2.hasGrantedAllScopes(response, SCOPE)) return fail("access_denied");
          // Stop a minute early, so that a save doesn't start with a token about to expire.
          const lifetime = (Number(response.expires_in) - 60) * 1000;
          const next = { value: response.access_token, expiresAt: Date.now() + lifetime, signedInAt: Date.now() };
          const before = session;
          let same = true;
          if (status !== "signed-out") {
            try {
              same = await isSamePerson(next.value);
            } catch (error) {
              return reject(error); // not knowing who it is, the page must stay as it was
            }
            if (session !== before) return fail(""); // signed out meanwhile, perhaps in another tab
          }
          remember(CHOOSE_ACCOUNT, "no");
          if (!same) session++;
          set("signed-in", next);
          resolve(same);
        },
        error_callback: (error) => fail(error.type),
      })
      .requestAccessToken({ prompt: recall(CHOOSE_ACCOUNT) === "yes" ? "select_account" : "" });
  });
}
