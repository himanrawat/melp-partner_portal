import {
  StaffApplicationResponseSchema,
  StaffMembersResponseSchema,
  StaffSetupResponseSchema,
  type StaffMember,
  type StaffSetupResponse,
} from "@melp/contracts";
import { staffCall } from "../../../lib/staff-api";
import { ActionForm } from "../../action-form";
import { rejectPayout, updateMember, updateOrganization, verifyPayout } from "../../actions";
import { AllowMembersSelect, RoleSelect } from "../../fields";

export const dynamic = "force-dynamic";

/** One organization: its settings, everyone with a membership, its partner application, agreement and payout details. */
export default async function OrganizationPage({ params }: Readonly<{ params: Promise<{ organizationId: string }> }>) {
  const { organizationId } = await params;
  const [members, application, setup] = await Promise.all([
    staffCall(`/staff/organizations/${organizationId}/members`, { schema: StaffMembersResponseSchema }),
    staffCall(`/staff/organizations/${organizationId}/application`, { schema: StaffApplicationResponseSchema }),
    staffCall(`/staff/organizations/${organizationId}/setup`, { schema: StaffSetupResponseSchema }),
  ]);
  if (!members.ok) return <p className="error-box">{members.message}</p>;
  const { organization: org } = members.data;
  return (
    <>
      <section aria-labelledby="org">
        <h1 id="org">{org.name}</h1>
        <p className="muted">
          Subdomain <b>{org.slug}</b> · domain {org.emailDomain ?? "public"} · members{" "}
          {org.allowMembers ? "allowed" : "not allowed"} · id {org.id}
        </p>
        <ActionForm action={updateOrganization} submit="Save" hidden={{ organizationId: org.id }}>
          <AllowMembersSelect keep="unchanged" />
          <label>
            Subdomain <input name="slug" placeholder={org.slug} />
          </label>
        </ActionForm>
      </section>

      <section aria-labelledby="members">
        <h2 id="members">People</h2>
        <table>
          <thead>
            <tr>
              <th>Person</th>
              <th>Membership</th>
              <th>Account</th>
              <th>Change role (active members)</th>
            </tr>
          </thead>
          <tbody>
            {members.data.members.map((m) => (
              <tr key={m.membershipId}>
                <td>
                  {m.name}
                  <br />
                  <span className="muted">{m.email}</span>
                </td>
                <td>
                  {m.status} · {m.role}
                  <br />
                  <span className="muted">{new Date(m.createdAt).toLocaleString()}</span>
                </td>
                <td>
                  {m.approvalStatus}
                  {m.mustChangePassword && <span className="muted"> · temporary password</span>}
                </td>
                <td>
                  <MemberAction member={m} organizationId={org.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="setup">
        <h2 id="setup">Agreement and payout details</h2>
        {setup.ok ? <Setup setup={setup.data} organizationId={org.id} /> : <p className="error-box">{setup.message}</p>}
      </section>

      <section aria-labelledby="application">
        <h2 id="application">Partner application</h2>
        {application.ok ? (
          <pre>{JSON.stringify(application.data, null, 2)}</pre>
        ) : (
          <p className="muted">{application.message}</p>
        )}
      </section>
    </>
  );
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");

/** The accepted agreement, and the payout details in full with Melp's decision on them. */
function Setup({ setup, organizationId }: Readonly<{ setup: StaffSetupResponse; organizationId: string }>) {
  const { agreement, payout } = setup;
  return (
    <>
      <h3>Agreement</h3>
      {agreement ? (
        <dl>
          <dt>Version</dt>
          <dd>{agreement.version}</dd>
          <dt>Legal name</dt>
          <dd>{agreement.legalName}</dd>
          <dt>Registered address</dt>
          <dd>
            {agreement.address}, {agreement.city} {agreement.postalCode}
          </dd>
          <dt>Accepted by</dt>
          <dd>
            {agreement.signerName}, {agreement.signerTitle}
          </dd>
          <dt>Accepted</dt>
          <dd>{when(agreement.acceptedAt)}</dd>
        </dl>
      ) : (
        <p className="muted">
          Not accepted yet. The admin accepts it in the onboarding modal once the application is approved.
        </p>
      )}

      <h3>Payout details</h3>
      {payout ? (
        <>
          <dl>
            <dt>Status</dt>
            <dd>
              <b>{payout.status}</b>
              {payout.reason && <span className="muted"> · {payout.reason}</span>}
            </dd>
            <dt>Account holder</dt>
            <dd>{payout.holder ?? "—"}</dd>
            <dt>Tax ID</dt>
            <dd>{payout.taxId ?? "—"}</dd>
            <dt>Account</dt>
            <dd>{payout.account ?? "—"}</dd>
            <dt>Bank code</dt>
            <dd>{payout.bankCode ?? "—"}</dd>
            <dt>Sent</dt>
            <dd>{when(payout.submittedAt)}</dd>
            <dt>Decided</dt>
            <dd>{when(payout.decidedAt)}</dd>
          </dl>
          <PayoutDecision status={payout.status} organizationId={organizationId} />
        </>
      ) : (
        <p className="muted">Nothing yet. The admin sends details or chooses “Add later” after the agreement.</p>
      )}
    </>
  );
}

/** Verify or reject sent details; "deferred" has nothing to decide on. */
function PayoutDecision({
  status,
  organizationId,
}: Readonly<{ status: NonNullable<StaffSetupResponse["payout"]>["status"]; organizationId: string }>) {
  if (status === "deferred")
    return <p className="muted">Put off (“Add later”): the partner adds details on the Earnings page.</p>;
  return (
    <div className="row">
      <ActionForm action={verifyPayout} submit="Verify" hidden={{ organizationId }} />
      <ActionForm action={rejectPayout} submit="Reject" tone="danger" hidden={{ organizationId }}>
        <label>
          Reason (the partner sees it) <input name="reason" required maxLength={500} />
        </label>
      </ActionForm>
    </div>
  );
}

/** Active members change role here; a pending person is decided on the requests list; a removed one was declined. */
function MemberAction({ member, organizationId }: Readonly<{ member: StaffMember; organizationId: string }>) {
  if (member.status === "pending")
    return <span className="muted">Waiting: accept or decline on the requests list.</span>;
  if (member.status === "removed") return <span className="muted">Declined.</span>;
  return (
    <ActionForm action={updateMember} submit="Change" hidden={{ organizationId, userId: member.userId }}>
      {/* keyed by role: a refreshed page shows the saved role, not the first one rendered */}
      <RoleSelect key={member.role} value={member.role} />
    </ActionForm>
  );
}
