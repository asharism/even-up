import { describe, expect, it } from "vitest";
import { allocate, formatCents, hundredthsToText, MAX_CENTS, parseCents } from "./money";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("parseCents", () => {
  it("reads typed dollars exactly, including values floats get wrong", () => {
    // 1.005 * 100 and 0.29 * 100 are not whole numbers in floating point.
    expect(parseCents("0.29")).toBe(29);
    expect(parseCents("1.15")).toBe(115);
    expect(parseCents("100")).toBe(10000);
    expect(parseCents("12.5")).toBe(1250);
    expect(parseCents(".75")).toBe(75);
    expect(parseCents(" $1,234.50 ")).toBe(123450);
  });

  it("refuses anything ambiguous instead of guessing at the user's money", () => {
    for (const text of ["", ".", "-5", "1.005", "1e3", "12,34", "1,2345", "abc", "1.2.3", "NaN"]) {
      expect(parseCents(text), text).toBeNull();
    }
  });

  it("caps amounts so that split arithmetic stays in exact integers", () => {
    expect(parseCents("99,999,999.99")).toBe(MAX_CENTS);
    expect(parseCents("100000000")).toBeNull();
    expect(Number.isSafeInteger(MAX_CENTS * 100_00)).toBe(true);
  });
});

it("formats what it parses, so editing never changes an amount", () => {
  for (const cents of [1, 10, 105, 123450, MAX_CENTS]) {
    expect(parseCents(formatCents(cents))).toBe(cents);
    expect(parseCents(hundredthsToText(cents))).toBe(cents);
  }
  expect(formatCents(-123456789)).toBe("-$1,234,567.89");
});

describe("allocate", () => {
  it("hands leftover cents to the earliest members when everyone is equal", () => {
    expect(allocate(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(allocate(200, [1, 1, 1])).toEqual([67, 67, 66]);
    expect(allocate(1, [1, 1, 1])).toEqual([1, 0, 0]);
  });

  it("hands leftover cents to the largest remainder, so nobody is off by a whole cent", () => {
    // Exact shares are 16.67, 33.33 and 50: the first is owed the extra cent most.
    expect(allocate(100, [1, 2, 3])).toEqual([17, 33, 50]);
    // Exact shares are 14.29 and 85.71: here it is the second.
    expect(allocate(100, [1, 6])).toEqual([14, 86]);
  });

  it("never creates or loses a cent", () => {
    const totals = [1, 2, 99, 100, 101, 9999, 1234567, MAX_CENTS];
    const weightings = [[1], [1, 1, 1, 1, 1, 1, 1], [3333, 3333, 3334], [1, 1000], [1000, 999, 7, 1]];
    for (const total of totals)
      for (const weights of weightings) {
        const parts = allocate(total, weights);
        expect(sum(parts)).toBe(total);
        expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true);
      }
  });
});
