// Small conveniences remembered on this device. Never the Google token (see google/kept-token.ts).

// Also kept here, because Safari throws when the user blocks all cookies. A question that was
// answered must then still go away until the page is reloaded.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export function recall(key: string): string | null {
  try {
    return localStorage.getItem(`even-up:${key}`) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function remember(key: string, value: string) {
  memory.set(key, value);
  try {
    localStorage.setItem(`even-up:${key}`, value);
  } catch {}
  listeners.forEach((listener) => listener());
}

export function onRemember(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
