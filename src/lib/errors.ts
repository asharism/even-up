import type { Errors } from "./validation";

/** Input the user can correct, keyed by form field. */
export class InputError extends Error {
  constructor(readonly errors: Errors) {
    super(Object.values(errors).join(" "));
  }
}

/** Something the user should be told, in words they can act on. */
export class AppError extends Error {}

/** A request to Google that failed. */
export class GoogleError extends AppError {
  constructor(
    readonly kind: "signed-out" | "no-access" | "forbidden" | "busy" | "setup" | "unreachable" | "rejected",
    message: string,
    /** Google's own names for what went wrong. */
    readonly reasons: string[] = [],
  ) {
    super(message);
  }
}
