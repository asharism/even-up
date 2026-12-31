// Dates are calendar days (YYYY-MM-DD) with no time zone.

/** Today on this computer's calendar, not in UTC. */
export function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** For a list: the year is only worth its room when it isn't the current one. */
export function dateParts(date: string, now: string): { month: string; day: string; year?: string } {
  const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
  const [year, , day] = date.split("-");
  return { month, day: String(Number(day)), ...(year !== now.slice(0, 4) && { year }) };
}
