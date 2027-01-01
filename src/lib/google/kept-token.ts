// Keeps Google's access token in this tab's sessionStorage, so that reloading the page doesn't sign anyone out.
// Any script running on the page could read it there. Never put it in localStorage, which every tab shares
// and which outlives them.
import { recall, remember } from "../device";

export type Token = {
  value: string;
  /** In milliseconds since 1970, and a minute before Google's own limit. */
  expiresAt: number;
  signedInAt: number;
};

const KEY = "even-up:sign-in";
const SIGNED_OUT_AT = "signed-out-at";

/** Replaces what was kept. Where the browser blocks storage, the token stays in memory only. */
export function keepToken(token: Token | null, scope: string) {
  try {
    sessionStorage.removeItem(KEY);
    if (token) sessionStorage.setItem(KEY, JSON.stringify({ ...token, scope }));
  } catch {}
}

/** Anything that can't be used any more is removed. */
export function keptToken(scope: string): Token | null {
  if (typeof window === "undefined") return null;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (
      typeof kept?.value === "string" &&
      kept.value !== "" &&
      Number.isFinite(kept.expiresAt) &&
      Date.now() < kept.expiresAt &&
      // A closed tab wasn't told about a sign-out, and reopening it can bring its storage back.
      kept.signedInAt > Number(recall(SIGNED_OUT_AT)) &&
      kept.scope === scope
    ) {
      return { value: kept.value, expiresAt: kept.expiresAt, signedInAt: kept.signedInAt };
    }
  } catch {}
  keepToken(null, scope);
  return null;
}

/** From now on no tab may use a token it kept before. */
export const rememberSignOut = () => remember(SIGNED_OUT_AT, String(Date.now()));

/**
 * Runs in the page before React. The exported page shows the sign-in screen, which must not flash by when
 * there is a token, so it is hidden until `RequireSignIn` knows more.
 */
export const RESTORING_SCRIPT = `try{if(JSON.parse(sessionStorage.getItem("${KEY}")).expiresAt>Date.now())document.documentElement.dataset.restoring=""}catch{}`;
