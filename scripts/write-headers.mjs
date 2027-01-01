// Writes out/_headers, which Netlify and Cloudflare Workers both read. The Content-Security-Policy lists
// a hash of every inline script Next.js put in the exported pages, so no other inline script can run.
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

const headers = `/*
  Content-Security-Policy: ${policy}
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Permissions-Policy: camera=(), geolocation=(), microphone=()
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
`;

// Cloudflare leaves out a longer line or a later rule with only a warning. That line is the policy above.
const lines = headers.split("\n");
const longest = Math.max(...lines.map((line) => line.length));
const rules = lines.filter((line) => /^\S/.test(line)).length;
if (longest > 2000 || rules > 100) {
  console.error(
    `out/_headers has a line of ${longest} characters and ${rules} rules. Cloudflare allows 2,000 characters a line and 100 rules.`,
  );
  process.exit(1);
}

writeFileSync("out/_headers", headers);
console.log(`Wrote out/_headers with ${hashes.size} inline script hashes.`);
