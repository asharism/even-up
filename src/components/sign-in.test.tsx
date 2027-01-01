// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FakeGoogle } from "../../test/fake-google";

// On a page that needs no account itself, such as an empty list of groups with the New group form open.
it("knows the same person again when a sign-in kept over a reload expires, so that what they typed stays", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "client");
  const google = new FakeGoogle();
  google.tokens.set("before", "ana@example.com").set("after", "ana@example.com");
  vi.stubGlobal("fetch", google.fetch);
  const now = Date.now();
  sessionStorage.setItem(
    "even-up:sign-in",
    JSON.stringify({
      value: "before",
      signedInAt: now,
      expiresAt: now + 60_000,
      scope: "https://www.googleapis.com/auth/drive.file",
    }),
  );
  const { RequireSignIn } = await import("./sign-in");
  const { isSamePerson } = await import("@/lib/google/api");
  const page = document.body.appendChild(document.createElement("div"));
  const root = createRoot(page);
  await act(async () => root.render(<RequireSignIn>the form</RequireSignIn>));
  expect(page.textContent).toBe("the form");

  google.tokens.delete("before");
  expect(await isSamePerson("after")).toBe(true);
  await act(async () => root.unmount());
});
