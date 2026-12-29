// The Sheets and Drive REST calls Even Up makes. Every request goes through `request`.
import { GoogleError } from "../errors";
import { getToken, tokenRefused } from "./auth";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

export type Cell = string | number | boolean;

type ErrorBody = {
  error?: { status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
};

function describe(status: number, body: ErrorBody): GoogleError {
  const reasons = [...(body.error?.errors ?? []), ...(body.error?.details ?? [])].map((e) => e.reason);
  const has = (...names: string[]) => names.some((name) => reasons.includes(name));
  if (status === 401) {
    return new GoogleError("signed-out", "Your Google sign-in has expired. Sign in again to carry on.");
  }
  if (status === 429 || has("rateLimitExceeded", "userRateLimitExceeded")) {
    return new GoogleError("busy", "Google is limiting requests right now. Wait a minute, then try again.");
  }
  if (has("accessNotConfigured", "SERVICE_DISABLED")) {
    return new GoogleError(
      "setup",
      "The Google Sheets API or Google Drive API is turned off for this app. Whoever set up the site needs to enable it in Google Cloud.",
    );
  }
  if (status === 404 || has("appNotAuthorizedToFile")) {
    return new GoogleError("no-access", "Even Up can't open this file with your Google account.");
  }
  if (status === 403) {
    return new GoogleError(
      "forbidden",
      "Your Google account isn't allowed to do that. To make changes, ask the group's creator to share the Sheet with you as an Editor.",
    );
  }
  if (status >= 500) return new GoogleError("unreachable", "Google had a problem. Try again in a moment.");
  return new GoogleError("rejected", `Google refused the request (error ${status}).`);
}

async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const token = getToken();
  let response: Response;
  let result: unknown;
  try {
    response = await fetch(url, {
      method,
      cache: "no-store", // spotting other people's changes depends on fresh reads
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    result = await response.json().catch((error) => {
      if (response.ok) throw error; // the answer was cut off
      return {};
    });
  } catch {
    throw new GoogleError("unreachable", "Couldn't reach Google. Check your connection, then try again.");
  }
  if (response.ok) return result as T;
  if (response.status === 401) tokenRefused(token);
  throw describe(response.status, result as ErrorBody);
}

const sheet = (id: string) => `${SHEETS}/${encodeURIComponent(id)}`;

// Drive

export type DriveFile = { id: string; name: string; ownedByMe?: boolean; modifiedTime?: string };

/** With the drive.file scope, Drive lists only files this app created or the user picked for it. */
export async function listSpreadsheets(): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
      orderBy: "modifiedTime desc",
      pageSize: "100",
      fields: "nextPageToken,files(id,name,ownedByMe,modifiedTime)",
      ...(pageToken && { pageToken }),
    });
    const page = await request<{ files: DriveFile[]; nextPageToken?: string }>(`${DRIVE}?${query}`);
    files.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

export type FileInfo = {
  id: string;
  name: string;
  trashed: boolean;
  capabilities: { canEdit: boolean; canTrash: boolean };
};

export const getFile = (id: string) =>
  request<FileInfo>(
    `${DRIVE}/${encodeURIComponent(id)}?fields=id,name,trashed,capabilities(canEdit,canTrash)`,
  );

export const updateFile = (id: string, change: { name?: string; trashed?: boolean }) =>
  request(`${DRIVE}/${encodeURIComponent(id)}?fields=id`, "PATCH", change);

// Sheets

export const createSpreadsheet = (spreadsheet: unknown) =>
  request<{ spreadsheetId: string }>(`${SHEETS}?fields=spreadsheetId`, "POST", spreadsheet);

/** Reads several ranges at once. Numbers and booleans arrive as such, not as formatted text. */
export async function readRanges(id: string, ranges: string[]): Promise<Cell[][][]> {
  const query = new URLSearchParams([
    ...ranges.map((range) => ["ranges", range]),
    ["valueRenderOption", "UNFORMATTED_VALUE"],
  ]);
  const result = await request<{ valueRanges: { values?: Cell[][] }[] }>(
    `${sheet(id)}/values:batchGet?${query}`,
  );
  return result.valueRanges.map((r) => r.values ?? []);
}

// RAW stores text exactly as typed, so a description like "=1+1" never becomes a formula.

export const writeRange = (id: string, range: string, values: Cell[][]) =>
  request(`${sheet(id)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`, "PUT", { values });

export const appendRow = (id: string, range: string, row: Cell[]) =>
  request(
    `${sheet(id)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    "POST",
    { values: [row] },
  );
