import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

it("lets only the site's scripts and the Google scripts it uses run", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "even-up-"));
  mkdirSync(path.join(cwd, "out"));
  writeFileSync(path.join(cwd, "out/index.html"), '<script src="/a.js"></script><script>start()</script>');
  execFileSync(process.execPath, [path.resolve(import.meta.dirname, "../scripts/write-headers.mjs")], { cwd });
  const scripts = /script-src ([^;]*)/.exec(readFileSync(path.join(cwd, "out/_headers"), "utf8"))![1].split(" ");
  // All of apis.google.com would also allow whatever else Google hosts there.
  expect(scripts).toEqual([
    "'self'",
    `'sha256-${createHash("sha256").update("start()").digest("base64")}'`,
    "https://accounts.google.com/gsi/client",
    "https://apis.google.com/js/api.js",
    "https://apis.google.com/_/scs/",
  ]);
});

// Cloudflare only warns, and then serves the site with no Content-Security-Policy at all.
it("stops the build when there are so many inline scripts that Cloudflare would drop the policy", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "even-up-"));
  mkdirSync(path.join(cwd, "out"));
  const scripts = Array.from({ length: 40 }, (_, i) => `<script>${i}</script>`).join("");
  writeFileSync(path.join(cwd, "out/index.html"), scripts);
  const script = path.resolve(import.meta.dirname, "../scripts/write-headers.mjs");
  const { status, stderr } = spawnSync(process.execPath, [script], { cwd, encoding: "utf8" });
  expect(status).toBe(1);
  expect(stderr).toContain("Cloudflare allows 2,000 characters");
  expect(existsSync(path.join(cwd, "out/_headers"))).toBe(false);
});
