// Written out in full because Next.js replaces each `process.env.NEXT_PUBLIC_*` at build time.
export const config = {
  clientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "",
  apiKey: process.env.NEXT_PUBLIC_GOOGLE_API_KEY ?? "",
  appId: process.env.NEXT_PUBLIC_GOOGLE_APP_ID ?? "",
};

export const missingConfig = [
  !config.clientId && "NEXT_PUBLIC_GOOGLE_CLIENT_ID",
  !config.apiKey && "NEXT_PUBLIC_GOOGLE_API_KEY",
  !config.appId && "NEXT_PUBLIC_GOOGLE_APP_ID",
].filter((name) => name !== false);
