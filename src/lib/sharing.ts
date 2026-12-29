// Who can open a group's Sheet. Nothing here runs without someone pressing a button for it.
import { AppError, GoogleError, InputError } from "./errors";
import * as api from "./google/api";

export type Access = {
  id: string;
  /** A name or address; for access that isn't one person's, what it covers. */
  label: string;
  email?: string;
  role: string;
  /** The owner always keeps access, and access that isn't one address's is managed in Google Sheets. */
  removable: boolean;
};

const ROLES: Record<string, string> = { owner: "Owner", writer: "Can edit", commenter: "Can view", reader: "Can view" };

export async function listAccess(groupId: string): Promise<Access[]> {
  const permissions = (await api.listPermissions(groupId)).filter((p) => !p.deleted);
  return permissions.map((p) => {
    const personal = p.type === "user" || p.type === "group";
    return {
      id: p.id,
      label: p.type === "anyone" ? "Anyone with the Sheet's link" : p.displayName || p.emailAddress || p.domain || "Someone",
      email: p.emailAddress,
      role: ROLES[p.role] ?? "Has access",
      removable: personal && p.role !== "owner",
    };
  });
}

/**
 * - emailed: Google accepted the invitation and sends the email.
 * - already: they could already edit, so nothing was sent.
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

/** Shares the Sheet as an editor. Always looks at who has access first, so nobody is emailed twice. */
export async function shareGroup(
  group: { id: string; name: string },
  emailText: string,
  link: string,
): Promise<ShareResult> {
  const email = emailText.trim();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    throw new InputError({ email: "Enter one email address, like name@gmail.com." });
  }
  const before = await api.listPermissions(group.id);
  const theirs = (list: api.Permission[]) =>
    list.find((p) => !p.deleted && p.emailAddress && mailbox(p.emailAddress) === mailbox(email));

  const existing = theirs(before);
  if (existing && canEdit(existing)) return "already";
  try {
    if (existing) {
      await api.makeEditor(group.id, existing.id);
      return "upgraded";
    }
    await api.shareWithEmail(
      group.id,
      email,
      `Join "${group.name}" on Even Up to split shared costs. Open it with this link, not the Sheet itself:\n${link}\n\nThe first time, sign in with this email address and choose the group's file.`,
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
    if (added && canEdit(added)) return existing ? "upgraded" : "unsure";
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
