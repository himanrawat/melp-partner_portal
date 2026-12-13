import { Inject, Injectable } from "@nestjs/common";
import type pg from "pg";
import { AUTH, AUTH_POOL, type Auth } from "./auth.js";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type NewCredentialUser = Readonly<{
  name: string;
  email: string;
  password: string;
  approvalStatus: ApprovalStatus;
  mustChangePassword: boolean;
}>;

export type PendingUser = Readonly<{ id: string; name: string; email: string; createdAt: Date }>;

export type UserProfile = Readonly<{
  id: string;
  name: string;
  email: string;
  approvalStatus: ApprovalStatus;
  mustChangePassword: boolean;
}>;

/**
 * The identity-table work partner access needs (ADR 0010), through Better
 * Auth's own pool (melp_auth) and helpers: creating credential users,
 * approval, temporary passwords and closing sessions. Business rules stay in
 * modules/access; this only reads and writes the four identity tables.
 */
@Injectable()
export class AuthAccounts {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(AUTH_POOL) private readonly pool: pg.Pool,
  ) {}

  async userIdByEmail(email: string): Promise<string | null> {
    const row = await this.pool.query<{ id: string }>("SELECT id FROM auth_user WHERE email = $1", [email]);
    return row.rows[0]?.id ?? null;
  }

  /** Creates the user and its email + password credential; removes the user again if the credential fails. */
  async createCredentialUser(input: NewCredentialUser): Promise<string> {
    const ctx = await this.auth.$context;
    const hash = await ctx.password.hash(input.password);
    const user = await ctx.internalAdapter.createUser(
      {
        email: input.email,
        name: input.name,
        emailVerified: false,
        approvalStatus: input.approvalStatus,
        mustChangePassword: input.mustChangePassword,
      },
      { method: "melp-access" },
    );
    try {
      await ctx.internalAdapter.linkAccount({
        providerId: "credential",
        accountId: user.id,
        userId: user.id,
        password: hash,
      });
    } catch (error) {
      await this.deleteUser(user.id);
      throw error;
    }
    return user.id;
  }

  /** Removes a user created moments ago whose sign-up could not finish (credentials and sessions cascade). */
  async deleteUser(userId: string): Promise<void> {
    await this.pool.query("DELETE FROM auth_user WHERE id = $1", [userId]);
  }

  async pendingUsers(): Promise<readonly PendingUser[]> {
    const rows = await this.pool.query<{ id: string; name: string; email: string; created_at: Date }>(
      "SELECT id, name, email, created_at FROM auth_user WHERE approval_status = 'pending' ORDER BY created_at, id",
    );
    return rows.rows.map((r) => ({ id: r.id, name: r.name, email: r.email, createdAt: r.created_at }));
  }

  /** Names, emails and access flags for Melp's staff views (ADR 0010); staff transactions cannot read auth_user. */
  async profiles(userIds: readonly string[]): Promise<readonly UserProfile[]> {
    if (userIds.length === 0) return [];
    const rows = await this.pool.query<{
      id: string;
      name: string;
      email: string;
      approval_status: ApprovalStatus;
      must_change_password: boolean;
    }>("SELECT id, name, email, approval_status, must_change_password FROM auth_user WHERE id = ANY($1::uuid[])", [
      [...userIds],
    ]);
    return rows.rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      approvalStatus: r.approval_status,
      mustChangePassword: r.must_change_password,
    }));
  }

  async approvalStatus(userId: string): Promise<ApprovalStatus | null> {
    const row = await this.pool.query<{ approval_status: ApprovalStatus }>(
      "SELECT approval_status FROM auth_user WHERE id = $1",
      [userId],
    );
    return row.rows[0]?.approval_status ?? null;
  }

  async setApproval(userId: string, status: ApprovalStatus): Promise<void> {
    await this.pool.query("UPDATE auth_user SET approval_status = $2, updated_at = now() WHERE id = $1", [
      userId,
      status,
    ]);
  }

  /** Signs the person out everywhere (a declined account). */
  async endSessions(userId: string): Promise<void> {
    await this.pool.query("DELETE FROM auth_session WHERE user_id = $1", [userId]);
  }

  async clearTemporaryPassword(userId: string): Promise<void> {
    await this.pool.query("UPDATE auth_user SET must_change_password = false, updated_at = now() WHERE id = $1", [
      userId,
    ]);
  }

  /** Better Auth's sign-in; the response carries the session cookie to pass on. */
  signIn(email: string, password: string, headers: Headers): Promise<Response> {
    return this.auth.api.signInEmail({ body: { email, password }, headers, asResponse: true });
  }

  /** Better Auth's password change for the caller's session; rejects a wrong current password. */
  changePassword(headers: Headers, currentPassword: string, newPassword: string): Promise<Response> {
    return this.auth.api.changePassword({ body: { currentPassword, newPassword }, headers, asResponse: true });
  }
}
