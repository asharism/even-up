// Who can open a group's Sheet. Nothing here runs without someone pressing a button for it.
import { AppError, GoogleError, InputError } from "./errors";
import * as api from "./google/api";
import { sameSession } from "./google/auth";
import { MAX_NAME } from "./validation";

export type Role = "writer" | "reader";

export type Access = {
  id: string;
  /** A name or address; for access that isn't one person's, what it covers. */
  label: string;
  /** Only "user" is one person. The others let in people who aren't in this list. */
  type: api.Permission["type"];
  email?: string;
  role: string;
  /** The owner always keeps access, and access that isn't one address's is managed in Google Sheets. */
  removable: boolean;
  /** Null when it can't be switched here: the owner, and access that isn't one address's. */
  access: "edit" | "view" | null;
};

const ROLES: Record<string, string> = { owner: "Owner", writer: "Can edit", commenter: "Can view", reader: "Can view" };

function accessFor(role: string, personal: boolean): Access["access"] {
  if (!personal) return null;
  if (role === "writer") return "edit";
  if (role === "reader" || role === "commenter") return "view";
  return null;
}

function labelFor(p: api.Permission): string {
  if (p.type === "anyone") return "Anyone with the Sheet's link";
  const name = p.displayName || p.emailAddress || p.domain;
  if (p.type === "group") return `Everyone in the Google Group ${name}`;
  if (p.type === "domain") return `Everyone at ${name}`;
  return name || "Someone";
}

/** "Everyone in …" and "Anyone with …" labels, for use inside a sentence. */
export const midSentence = (label: string) => label[0].toLowerCase() + label.slice(1);

/**
 * The ways in that aren't one person's, in words for the middle of a sentence; null when there are none.
 * Who they let in isn't known here, so nobody can be promised to be out while there are any.
 */
export function otherWaysIn(access: Access[]): string | null {
  const ways = access.filter((a) => a.type !== "user").map((a) => midSentence(a.label));
  return ways.length === 0 ? null : ways.join(" and ");
}

export async function listAccess(groupId: string): Promise<Access[]> {
  const permissions = (await api.listPermissions(groupId)).filter((p) => !p.deleted);
  return permissions.map((p) => {
    const personal = p.type === "user" || p.type === "group";
    return {
      id: p.id,
      label: labelFor(p),
      type: p.type,
      email: p.emailAddress,
      role: ROLES[p.role] ?? "Has access",
      removable: personal && p.role !== "owner",
      access: accessFor(p.role, personal),
    };
  });
}

/**
 * - emailed: Google accepted the invitation and sends the email.
 * - already: they could already do what was asked, so nothing was sent.
 * - upgraded: they could only look before. Google doesn't email about that.
 * - unsure: they have access, but Google reported a problem, so the email may not have gone out.
 */
export type ShareResult = "emailed" | "already" | "upgraded" | "unsure";

/** Gmail ignores case, dots and anything after a plus, so these are one mailbox. */
function mailbox(email: string): string {
  const [name, domain] = email.toLowerCase().split("@");
  if (domain !== "gmail.com" && domain !== "googlemail.com") return `${name}@${domain}`;
  return `${name.replace(/\+.*/, "").replaceAll(".", "")}@gmail.com`;
}

const canEdit = (p: api.Permission) => p.role !== "reader" && p.role !== "commenter";

const hasRole = (p: api.Permission, role: Role) => (role === "writer" ? canEdit(p) : !canEdit(p));

/**
 * The group's name as it goes into an email that comes from Google in the sender's name. Any editor can
 * rename the group, in Google Sheets to anything, so a name that could pass for a message or a link is cut or left out.
 */
function nameInEmail(name: string): string | null {
  const line = name
    .normalize("NFKC") // look-alike dots become real ones
    .replace(/(?!\u200d)\p{Cf}/gu, "") // invisible, except the joiner that emoji need
    .replace(/[\s\p{Cc}]+/gu, " ")
    .replaceAll('"', "'")
    .trim();
  const visible = line.replaceAll("\u200d", "");
  if (!visible || /:\/\/|@|[\p{L}\p{N}\p{M}][.。][\p{L}\p{N}\p{M}]{2,}/u.test(visible)) return null;
  const letters = [...line];
  return letters.length > MAX_NAME ? `${letters.slice(0, MAX_NAME).join("")}…` : line;
}

/** Shares the Sheet. Always looks at who has access first, so nobody is emailed twice. */
export async function shareGroup(
  group: { id: string; name: string },
  emailText: string,
  link: string,
  role: Role,
): Promise<ShareResult> {
  const email = emailText.trim();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    throw new InputError({ email: "Enter one email address, like name@gmail.com." });
  }
  const checkSession = sameSession();
  const before = await api.listPermissions(group.id);
  const theirs = (list: api.Permission[]) =>
    list.find((p) => !p.deleted && p.emailAddress && mailbox(p.emailAddress) === mailbox(email));

  const existing = theirs(before);
  // An invitation never lowers what someone can already do.
  if (existing && (canEdit(existing) || role === "reader")) return "already";
  const name = nameInEmail(group.name);
  const called = name ? `"${name}"` : "a group";
  const invitation =
    role === "reader"
      ? `See ${called} on Even Up. You can look at its expenses, payments and balances, but not change them.`
      : `Join ${called} on Even Up to split shared costs.`;
  checkSession();
  try {
    if (existing) {
      await api.setRole(group.id, existing.id, role);
      return "upgraded";
    }
    await api.shareWithEmail(
      group.id,
      email,
      `${invitation} Open it with this link, not the Sheet itself:\n${link}\n\nThe first time, sign in with this email address and choose the group's file.`,
      role,
    );
    return "emailed";
  } catch (error) {
    if (!(error instanceof GoogleError) || error.kind === "signed-out") throw error;
    // Google can share and still report an error, for example when only its email failed.
    const after = await api.listPermissions(group.id).catch(() => null);
    if (!after) {
      if (error.kind !== "unreachable") throw explain(error);
      throw new AppError("Couldn't confirm whether this was shared. Try again; Even Up checks first, so nobody is invited twice.");
    }
    // Google may write the address differently from what was typed, so also look for anyone new.
    const added = theirs(after) ?? after.find((p) => p.type === "user" && !before.some((b) => b.id === p.id));
    if (added && hasRole(added, role)) return existing ? "upgraded" : "unsure";
    throw explain(error);
  }
}

function explain(error: GoogleError): AppError {
  if (error.kind === "busy" && error.reasons.includes("sharingRateLimitExceeded")) {
    return new AppError("Google is limiting how many people you can invite right now. Nothing was shared. Try again later, perhaps tomorrow.");
  }
  if (error.kind === "forbidden" || error.kind === "rejected") {
    return new AppError(
      "Google didn't allow sharing with this address, so nothing was shared. Check that they use it to sign in to Google. If you or they have a work or school account, that organization may block sharing.",
    );
  }
  return error;
}

/** Lets someone who only looks make changes, or the other way round. */
export async function changeRole(groupId: string, permissionId: string, role: Role) {
  try {
    await api.setRole(groupId, permissionId, role);
  } catch (error) {
    if (!(error instanceof GoogleError) || error.kind === "signed-out") throw error;
    const permissions = await api.listPermissions(groupId).catch(() => null);
    const entry = permissions?.find((p) => p.id === permissionId);
    if (entry && hasRole(entry, role)) return;
    if (permissions && !entry) throw new AppError("They no longer have access. Invite them again.");
    if (!permissions && error.kind === "unreachable") {
      throw new AppError("Couldn't confirm whether their access was changed. Try again, or check who has access.");
    }
    if (error.kind === "forbidden" || error.kind === "rejected") {
      throw new AppError("Google didn't allow changing their access here. Open the Sheet and use Share there.");
    }
    throw error;
  }
}

export async function removeAccess(groupId: string, permissionId: string) {
  const gone = async () => !(await api.listPermissions(groupId)).some((p) => p.id === permissionId);
  try {
    await api.deletePermission(groupId, permissionId);
  } catch (error) {
    if (!(error instanceof GoogleError) || error.kind === "signed-out") throw error;
    // It may have worked, or someone else got there first.
    const removed = await gone().catch(() => null);
    if (removed) return;
    if (removed === null && error.kind === "unreachable") {
      throw new AppError("Couldn't confirm whether their access was removed. Try again, or check who has access.");
    }
    if (error.kind === "forbidden" || error.kind === "rejected" || error.kind === "no-access") {
      throw new AppError("Google didn't allow removing their access here. Open the Sheet and use Share there.");
    }
    throw error;
  }
}
