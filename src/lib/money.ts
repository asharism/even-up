// All money is integer cents. Text is parsed digit by digit, never through a float.

/** $99,999,999.99. Keeps cents × weight far inside Number.MAX_SAFE_INTEGER. */
export const MAX_CENTS = 9_999_999_999;

/** Reads a non-negative number with up to two decimals as hundredths: "12.5" → 1250. */
export function parseHundredths(text: string): number | null {
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const whole = (match[1] ?? "0").replaceAll(",", "");
  const value = Number(whole + (match[2] ?? "").padEnd(2, "0"));
  return value <= MAX_CENTS ? value : null;
}

/** Parses a dollar amount such as "1,234.50" or "$20". Returns null when it is not one. */
export function parseCents(text: string): number | null {
  return parseHundredths(text.trim().replace(/^\$/, ""));
}

/** 1250 → "12.50". Used to fill in form fields. */
export function hundredthsToText(value: number): string {
  return `${Math.trunc(value / 100)}.${String(value % 100).padStart(2, "0")}`;
}

export function formatCents(cents: number): string {
  const [whole, decimals] = hundredthsToText(Math.abs(cents)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${cents < 0 ? "-" : ""}$${grouped}.${decimals}`;
}

/**
 * Divides `total` in proportion to integer weights so the parts sum exactly to it.
 * Leftover cents go to the largest remainders; ties go to whoever comes first.
 */
export function allocate(total: number, weights: number[]): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const parts = weights.map((w) => Math.floor((total * w) / weightSum));
  const remainders = weights.map((w) => (total * w) % weightSum);
  const leftover = total - parts.reduce((a, b) => a + b, 0);
  weights
    .map((_, i) => i)
    .sort((a, b) => remainders[b] - remainders[a] || a - b)
    .slice(0, leftover)
    .forEach((i) => parts[i]++);
  return parts;
}
