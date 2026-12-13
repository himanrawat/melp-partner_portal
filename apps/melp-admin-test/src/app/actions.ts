"use server";

import { revalidatePath } from "next/cache";
import { CreatePartnerResponseSchema, PartnerRoleSchema, StaffOrganizationSchema } from "@melp/contracts";
import { staffCall } from "../lib/staff-api";

/** What a form shows after its action: a result line, and a secret (temporary password) shown once. */
export type ActionState = Readonly<{ ok: boolean; message: string; secret?: string }> | null;

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
/** "true" / "false" from a yes/no choice; undefined for "keep as is" or nothing chosen. */
const choice = (form: FormData, name: string) => {
  const value = text(form, name);
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
};
const role = (form: FormData) => {
  const parsed = PartnerRoleSchema.safeParse(text(form, "role"));
  return parsed.success ? parsed.data : undefined;
};

function done(result: { ok: boolean; message?: string }, success: string): ActionState {
  if (!result.ok) return { ok: false, message: result.message ?? "Failed." };
  revalidatePath("/", "layout");
  return { ok: true, message: success };
}

/** POST /staff/partner-requests/:userId/accept */
export async function acceptRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const body = { allowMembers: choice(form, "allowMembers"), role: role(form) };
  const result = await staffCall(`/staff/partner-requests/${text(form, "userId")}/accept`, { method: "POST", body });
  return done(result, "Accepted.");
}

/** POST /staff/partner-requests/:userId/decline */
export async function declineRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await staffCall(`/staff/partner-requests/${text(form, "userId")}/decline`, { method: "POST" });
  return done(result, "Declined: the account is closed.");
}

/** POST /staff/partners (flows 1 and 3) */
export async function createPartner(_: ActionState, form: FormData): Promise<ActionState> {
  const body = {
    name: text(form, "name"),
    email: text(form, "email"),
    company: text(form, "company"),
    allowMembers: choice(form, "allowMembers") ?? false,
    role: role(form),
  };
  const result = await staffCall("/staff/partners", { method: "POST", body, schema: CreatePartnerResponseSchema });
  if (!result.ok) return { ok: false, message: result.message };
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: `Created ${body.email}. Temporary password (shown once):`,
    secret: result.data.temporaryPassword,
  };
}

/** PATCH /staff/organizations/:organizationId */
export async function updateOrganization(_: ActionState, form: FormData): Promise<ActionState> {
  const slug = text(form, "slug");
  const body = { allowMembers: choice(form, "allowMembers"), slug: slug || undefined };
  const result = await staffCall(`/staff/organizations/${text(form, "organizationId")}`, {
    method: "PATCH",
    body,
    schema: StaffOrganizationSchema,
  });
  return done(result, "Saved.");
}

/** POST /staff/organizations/:organizationId/payout/verify */
export async function verifyPayout(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await staffCall(`/staff/organizations/${text(form, "organizationId")}/payout/verify`, {
    method: "POST",
  });
  return done(result, "Payout details verified.");
}

/** POST /staff/organizations/:organizationId/payout/reject; the partner sees the reason. */
export async function rejectPayout(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await staffCall(`/staff/organizations/${text(form, "organizationId")}/payout/reject`, {
    method: "POST",
    body: { reason: text(form, "reason") },
  });
  return done(result, "Payout details rejected.");
}

/** PATCH /staff/organizations/:organizationId/members/:userId */
export async function updateMember(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await staffCall(
    `/staff/organizations/${text(form, "organizationId")}/members/${text(form, "userId")}`,
    { method: "PATCH", body: { role: role(form) } },
  );
  return done(result, "Role changed.");
}
