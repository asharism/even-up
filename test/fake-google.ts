// A stand-in for the parts of the Sheets and Drive APIs that Even Up calls, for tests only.
// It answers at the HTTP level, so everything above `fetch` is the real code.

type Cell = string | number | boolean;
type Tab = { sheetId: number; title: string; index: number; values: Cell[][] };
type File = {
  id: string;
  name: string;
  owner: string;
  trashed: boolean;
  modifiedTime?: string;
  tabs: Tab[];
  /** Everything sent to spreadsheets.create. */
  created: Created;
  editors: Set<string>;
  viewers: Set<string>;
  /** False when the owner turned off "Editors can change permissions and share". */
  writersCanShare?: boolean;
  /** Access that isn't one person's, which can only be given in Google Sheets. */
  wideAccess?: { id: string; type: "group" | "domain" | "anyone"; role: string; [detail: string]: string }[];
  /** Users who created the file with the app or chose it in Picker, as drive.file requires. */
  opened: Set<string>;
};
type Created = {
  properties: { title: string };
  sheets: {
    properties: { sheetId: number; title: string; index: number };
    data: { rowData: { values: { userEnteredValue: Record<string, Cell>; userEnteredFormat?: object }[] }[] }[];
    protectedRanges?: { range: { sheetId: number }; warningOnly?: boolean }[];
  }[];
};
type Reply = { status: number; body: unknown };

/** What goes wrong with a request: an error status, no connection, or a lost answer. */
export type Fault = Reply | "offline" | "answer lost";
export type FakeRequest = { method: string; url: string; body?: unknown };

const error = (status: number, reason: string): Reply => ({
  status,
  body: { error: { code: status, errors: [{ reason }], message: reason } },
});

const permissionId = (user: string) => `account-${user.replace(/\W/g, "-")}`;

const colIndex = (letters: string) => {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

export class FakeGoogle {
  files = new Map<string, File>();
  requests: FakeRequest[] = [];
  /** Every email Google would have sent. Nothing ever leaves the fake. */
  emails: { to: string; message: string }[] = [];
  /** Token → user. Remove one to make it expire. */
  tokens = new Map<string, string>();
  /** Return a fault to make a request fail. */
  fault: (request: FakeRequest) => Fault | undefined = () => undefined;
  /** Runs before a request is answered, to act as another person in the meantime. */
  before: (request: FakeRequest) => void = () => {};

  /** Returns null when the connection fails. */
  handle(method: string, url: string, authorization: string | undefined, bodyText?: string): Reply | null {
    const request = { method, url, body: bodyText ? JSON.parse(bodyText) : undefined };
    this.requests.push(request);
    this.before(request);
    const fault = this.fault(request);
    if (fault === "offline") return null;
    if (fault && fault !== "answer lost") return fault;
    const user = this.tokens.get(authorization?.replace("Bearer ", "") ?? "");
    const reply = user ? this.answer(request, user) : error(401, "authError");
    return fault === "answer lost" ? null : reply;
  }

  fetch = async (url: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const authorization = new Headers(init.headers).get("Authorization") ?? undefined;
    const reply = this.handle(init.method ?? "GET", String(url), authorization, init.body as string | undefined);
    if (!reply) throw new TypeError("Failed to fetch");
    if (reply.status === 204) return new Response(null, { status: 204 });
    return Response.json(reply.body, { status: reply.status });
  };

  tab(id: string, title: string): Cell[][] {
    return this.files.get(id)!.tabs.find((t) => t.title === title)!.values;
  }

  private answer({ method, url, body }: FakeRequest, user: string): Reply {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname === "www.googleapis.com") return this.drive(method, pathname, searchParams, body, user);

    const [, id, action] = /^\/v4\/spreadsheets(?:\/([^/]+)\/(.+))?$/.exec(decodeURIComponent(pathname)) ?? [];
    if (method === "POST" && !id) return this.create(body as Created, user);
    const file = this.files.get(id);
    if (!file || !file.opened.has(user) || !this.canRead(file, user)) return error(403, "forbidden");

    if (method === "GET" && action === "values:batchGet") {
      if (searchParams.get("valueRenderOption") !== "UNFORMATTED_VALUE") throw new Error("Expected raw values");
      const found = searchParams.getAll("ranges").map((range) => this.range(file, range));
      if (found.some((r) => !r)) return error(400, "badRequest"); // unable to parse range
      return {
        status: 200,
        body: {
          valueRanges: found.map((r) => ({
            values: r!.tab.values.slice(r!.from, r!.to).map((row) => row.slice(r!.startCol, r!.startCol + r!.width)),
          })),
        },
      };
    }

    if (!this.canEdit(file, user)) return error(403, "forbidden");

    if (searchParams.get("valueInputOption") !== "RAW") throw new Error("Writes must be RAW");
    const { values } = structuredClone(body) as { values: Cell[][] };
    const [, name, append] = /^values\/(.+?)(:append)?$/.exec(action)!;
    const target = this.range(file, name);
    if (!target) return error(400, "badRequest");
    if (append) {
      if (searchParams.get("insertDataOption") !== "INSERT_ROWS") throw new Error("Appends must insert rows");
      target.tab.values.push(...values);
    } else {
      this.overlay(target, values);
    }
    return { status: 200, body: {} };
  }

  private overlay(
    target: { tab: Tab; from: number; startCol: number },
    values: Cell[][],
  ) {
    values.forEach((row, i) => {
      const rowIndex = target.from + i;
      const cells = (target.tab.values[rowIndex] ??= []);
      while (cells.length < target.startCol) cells.push("");
      cells.splice(target.startCol, row.length, ...row);
    });
  }

  private range(file: File, a1: string) {
    const single = /^(\w+)!([A-Z]+)(\d+)$/.exec(a1);
    if (single) {
      const tab = file.tabs.find((t) => t.title === single[1]);
      if (!tab) return undefined;
      const row = Number(single[3]) - 1;
      const startCol = colIndex(single[2]);
      return { tab, from: row, to: row + 1, startCol, width: 1 };
    }
    const [, title, startLetters, startRow, endLetters, endRow] =
      /^(\w+)!([A-Z]+)(\d*):([A-Z]+)(\d*)$/.exec(a1) ?? [];
    const tab = file.tabs.find((t) => t.title === title);
    if (!tab) return undefined;
    const startCol = colIndex(startLetters);
    const endCol = colIndex(endLetters);
    return {
      tab,
      from: startRow ? Number(startRow) - 1 : 0,
      to: endRow ? Number(endRow) : undefined,
      startCol,
      width: endCol - startCol + 1,
    };
  }

  private canEdit = (file: File, user: string) => file.owner === user || file.editors.has(user);
  private canRead = (file: File, user: string) => this.canEdit(file, user) || file.viewers.has(user);

  private create(created: Created, user: string): Reply {
    const id = `sheet-${this.files.size + 1}`;
    this.files.set(id, {
      id,
      name: created.properties.title,
      owner: user,
      trashed: false,
      created,
      tabs: created.sheets.map(({ properties, data }) => ({
        ...properties,
        values: data[0].rowData.map((row) => row.values.map((v) => Object.values(v.userEnteredValue)[0])),
      })),
      editors: new Set(),
      viewers: new Set(),
      opened: new Set([user]),
    });
    return { status: 200, body: { spreadsheetId: id } };
  }

  private canShare = (file: File, user: string) =>
    file.owner === user || (file.editors.has(user) && file.writersCanShare !== false);

  private permissions(file: File, method: string, id: string | undefined, query: URLSearchParams, body: unknown, user: string): Reply {
    if (!this.canShare(file, user)) return error(403, "insufficientFilePermissions");
    const entry = (email: string, role: string) => ({
      id: permissionId(email),
      type: "user",
      role,
      emailAddress: email,
      displayName: email.split("@")[0],
    });
    const all = [
      entry(file.owner, "owner"),
      ...[...file.editors].map((email) => entry(email, "writer")),
      ...[...file.viewers].map((email) => entry(email, "reader")),
      ...(file.wideAccess ?? []),
    ] as ReturnType<typeof entry>[];
    if (method === "GET") return { status: 200, body: { permissions: all } };
    if (method === "POST") {
      const { type, role, emailAddress } = body as { type: string; role: string; emailAddress: string };
      if (type !== "user" || (role !== "writer" && role !== "reader")) throw new Error("Even Up only adds people as editors or viewers");
      if (query.get("sendNotificationEmail") !== "true") throw new Error("Google must send the email");
      file.viewers.delete(emailAddress);
      file.editors.delete(emailAddress);
      if (role === "writer") file.editors.add(emailAddress);
      else file.viewers.add(emailAddress);
      this.emails.push({ to: emailAddress, message: query.get("emailMessage") ?? "" });
      return { status: 200, body: { id: permissionId(emailAddress) } };
    }
    const target = all.find((p) => p.id === id);
    if (!target) return error(404, "notFound");
    if (target.role === "owner") return error(403, "insufficientFilePermissions");
    if (method === "PATCH") {
      const { role } = body as { role: string };
      if (role !== "writer" && role !== "reader") throw new Error("Even Up only sets writer or reader");
      file.viewers.delete(target.emailAddress);
      file.editors.delete(target.emailAddress);
      if (role === "writer") file.editors.add(target.emailAddress);
      else file.viewers.add(target.emailAddress);
      return { status: 200, body: { id } };
    }
    file.viewers.delete(target.emailAddress);
    file.editors.delete(target.emailAddress);
    file.wideAccess = file.wideAccess?.filter((p) => p.id !== id);
    return { status: 204, body: undefined };
  }

  private drive(method: string, path: string, query: URLSearchParams, body: unknown, user: string): Reply {
    const visible = (f: File) => f.opened.has(user) && this.canRead(f, user);
    if (path === "/drive/v3/about") {
      if (!query.get("fields")) return error(400, "fieldsRequired");
      return { status: 200, body: { user: { permissionId: permissionId(user) } } };
    }
    const [, sharedId, permission] = /^\/drive\/v3\/files\/([^/]+)\/permissions(?:\/([^/]+))?$/.exec(path) ?? [];
    if (sharedId) {
      const file = this.files.get(decodeURIComponent(sharedId));
      if (!file || !visible(file)) return error(404, "notFound");
      return this.permissions(file, method, permission, query, body, user);
    }
    const id = /^\/drive\/v3\/files\/([^/]+)$/.exec(path)?.[1];
    if (!id) {
      const files = [...this.files.values()].filter((f) => visible(f) && !f.trashed);
      return {
        status: 200,
        body: {
          files: files.map((f) => ({
            id: f.id,
            name: f.name,
            ownedByMe: f.owner === user,
            modifiedTime: f.modifiedTime,
            capabilities: { canEdit: this.canEdit(f, user) },
          })),
        },
      };
    }
    const file = this.files.get(decodeURIComponent(id));
    if (!file || !visible(file)) return error(404, "notFound");
    if (method === "PATCH") {
      const change = body as { name?: string; trashed?: boolean };
      const allowed = change.trashed === undefined ? this.canEdit(file, user) : file.owner === user;
      if (!allowed) return error(403, "insufficientFilePermissions");
      Object.assign(file, change);
      return { status: 200, body: { id: file.id } };
    }
    return {
      status: 200,
      body: {
        id: file.id,
        name: file.name,
        trashed: file.trashed,
        capabilities: { canEdit: this.canEdit(file, user), canTrash: file.owner === user, canShare: this.canShare(file, user) },
      },
    };
  }
}
