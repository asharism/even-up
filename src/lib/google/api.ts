// The Sheets and Drive REST calls Even Up makes. Every request goes through `request`.
import { GoogleError } from "../errors";
import { auth, getToken, tokenRefused } from "./auth";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

export type Cell = string | number | boolean;

type ErrorBody = {
  error?: { status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
};

function describe(status: number, body: ErrorBody): GoogleError {
  const reasons = [...(body.error?.errors ?? []), ...(body.error?.details ?? [])].map((e) => e.reason ?? "");
  const has = (...names: string[]) => names.some((name) => reasons.includes(name));
  if (status === 401) {
    return new GoogleError("signed-out", "Your Google sign-in has expired. Sign in again to carry on.");
  }
  if (status === 429 || has("rateLimitExceeded", "userRateLimitExceeded")) {
    return new GoogleError("busy", "Google is limiting requests right now. Wait a minute, then try again.");
  }
  if (has("sharingRateLimitExceeded")) {
    return new GoogleError("busy", "Google is limiting sharing right now. Try again later.", reasons);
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
      reasons,
    );
  }
  if (status >= 500) return new GoogleError("unreachable", "Google had a problem. Try again in a moment.");
  return new GoogleError("rejected", `Google refused the request (error ${status}).`, reasons);
}

async function request<T>(url: string, method = "GET", body?: unknown, token = getToken()): Promise<T> {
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
    // Removing a permission answers with nothing at all.
    result = response.ok && method === "DELETE" ? undefined : await response.json().catch((error) => {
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

export type DriveFile = {
  id: string;
  name: string;
  ownedByMe?: boolean;
  modifiedTime?: string;
  capabilities?: { canEdit: boolean };
};

/** With the drive.file scope, Drive lists only files this app created or the user picked for it. */
export async function listSpreadsheets(): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
      orderBy: "modifiedTime desc",
      pageSize: "100",
      fields: "nextPageToken,files(id,name,ownedByMe,modifiedTime,capabilities/canEdit)",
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
  capabilities: { canEdit: boolean; canTrash: boolean; canShare: boolean };
};

export const getFile = (id: string) =>
  request<FileInfo>(
    `${DRIVE}/${encodeURIComponent(id)}?fields=id,name,trashed,capabilities(canEdit,canTrash,canShare)`,
  );

export const updateFile = (id: string, change: { name?: string; trashed?: boolean }) =>
  request(`${DRIVE}/${encodeURIComponent(id)}?fields=id`, "PATCH", change);

const lookUpAccount = (token: string) =>
  request<{ user: { permissionId: string } }>(
    "https://www.googleapis.com/drive/v3/about?fields=user(permissionId)", "GET", undefined, token,
  ).then((about) => about.user.permissionId);

let account: { token: string; session: number; id: Promise<string> } | null = null;

/** Google's opaque ID for whoever is signed in. Looked up again after each sign-in, which may be someone else. */
export async function getAccountId(): Promise<string> {
  const token = getToken();
  if (account?.token !== token) {
    const id = lookUpAccount(token);
    account = { token, session: auth.getSession(), id };
    id.catch(() => {
      if (account?.id === id) account = null;
    });
  }
  account!.session = auth.getSession(); // `isSamePerson` may have found it just before a new session began
  return account!.id;
}

/** Whether `token` is for whoever the page on screen belongs to. Not knowing who that was counts as no. */
export async function isSamePerson(token: string): Promise<boolean> {
  const session = auth.getSession();
  const before = account?.session === session ? await account.id.catch(() => null) : null;
  if (before === null) return false;
  const now = await lookUpAccount(token);
  account = { token, session, id: Promise.resolve(now) };
  return before === now;
}

// Permissions. Google wants changes to one file made one at a time.

export type Permission = {
  id: string;
  type: "user" | "group" | "domain" | "anyone";
  role: string;
  emailAddress?: string;
  displayName?: string;
  domain?: string;
  deleted?: boolean;
};

const permissionsUrl = (id: string) => `${DRIVE}/${encodeURIComponent(id)}/permissions`;

export async function listPermissions(id: string): Promise<Permission[]> {
  const permissions: Permission[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      pageSize: "100",
      fields: "nextPageToken,permissions(id,type,role,emailAddress,displayName,domain,deleted)",
      ...(pageToken && { pageToken }),
    });
    const page = await request<{ permissions: Permission[]; nextPageToken?: string }>(`${permissionsUrl(id)}?${query}`);
    permissions.push(...page.permissions);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return permissions;
}

/** Adds someone with `role`. Google emails them `message` with its own link to the file. */
export const shareWithEmail = (id: string, emailAddress: string, message: string, role: "writer" | "reader") =>
  request(
    `${permissionsUrl(id)}?${new URLSearchParams({ sendNotificationEmail: "true", emailMessage: message, fields: "id" })}`,
    "POST",
    { type: "user", role, emailAddress },
  );

export const setRole = (id: string, permissionId: string, role: "writer" | "reader") =>
  request(`${permissionsUrl(id)}/${encodeURIComponent(permissionId)}?fields=id`, "PATCH", { role });

export const deletePermission = (id: string, permissionId: string) =>
  request(`${permissionsUrl(id)}/${encodeURIComponent(permissionId)}`, "DELETE");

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
