// Writes out/_headers for Netlify. The Content-Security-Policy lists a hash of every inline script
// Next.js put in the exported pages, so no other inline script can run.
import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";

const hashes = new Set();
for (const file of globSync("out/**/*.html")) {
  const html = readFileSync(file, "utf8");
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\ssrc=/.test(attributes) || !code) continue;
    hashes.add(`'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  }
}

const policy = [
  "default-src 'self'",
  // For Picker, only the two places on apis.google.com that its loader uses.
  `script-src 'self' ${[...hashes].sort().join(" ")} https://accounts.google.com/gsi/client https://apis.google.com/js/api.js https://apis.google.com/_/scs/`,
  // Google's scripts and the UI components set inline styles.
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: https://*.gstatic.com https://*.googleusercontent.com",
  "connect-src 'self' https://sheets.googleapis.com https://www.googleapis.com https://accounts.google.com/gsi/",
  "frame-src https://accounts.google.com/gsi/ https://docs.google.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

writeFileSync(
  "out/_headers",
  `/*
  Content-Security-Policy: ${policy}
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Permissions-Policy: camera=(), geolocation=(), microphone=()
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
`,
);
console.log(`Wrote out/_headers with ${hashes.size} inline script hashes.`);
