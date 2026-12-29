// Small conveniences remembered on this device. Never the Google token.

/** Safari throws when the user blocks all cookies, and forgetting a convenience is fine. */
export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`even-up:${key}`);
  } catch {
    return null;
  }
}

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(`even-up:${key}`, value);
  } catch {}
}
