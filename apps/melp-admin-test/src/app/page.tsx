import Link from "next/link";
import { PartnerRequestsResponseSchema, StaffOrganizationsResponseSchema, type PartnerRequest } from "@melp/contracts";
import { staffCall } from "../lib/staff-api";
import { ActionForm } from "./action-form";
import { acceptRequest, createPartner, declineRequest } from "./actions";
import { AllowMembersSelect, RoleSelect } from "./fields";

export const dynamic = "force-dynamic";

/** Partner and join requests, creating a partner, and every organization. */
export default async function Home() {
  const [requests, organizations] = await Promise.all([
    staffCall("/staff/partner-requests", { schema: PartnerRequestsResponseSchema }),
    staffCall("/staff/organizations", { schema: StaffOrganizationsResponseSchema }),
  ]);
  return (
    <>
      <section aria-labelledby="requests">
        <h2 id="requests">Requests waiting for Melp</h2>
        {requests.ok ? <Requests requests={requests.data.requests} /> : <p className="error-box">{requests.message}</p>}
      </section>

      <section aria-labelledby="create">
        <h2 id="create">Create a partner (website form or outreach)</h2>
        <ActionForm action={createPartner} submit="Create partner">
          <label>
            Name <input name="name" required />
          </label>
          <label>
            Work email <input name="email" type="email" required />
          </label>
          <label>
            Company <input name="company" required />
          </label>
          <AllowMembersSelect keep="no (default)" />
          <RoleSelect optional />
        </ActionForm>
      </section>

      <section aria-labelledby="orgs">
        <h2 id="orgs">Organizations</h2>
        {organizations.ok ? (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Subdomain</th>
                <th>Domain</th>
                <th>Allow members</th>
                <th>Active</th>
                <th>Pending</th>
                <th>Application</th>
                <th>Agreement</th>
                <th>Payout</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {organizations.data.organizations.map((org) => (
                <tr key={org.id}>
                  <td>
                    <Link href={`/organizations/${org.id}`}>{org.name}</Link>
                  </td>
                  <td>{org.slug}</td>
                  <td>{org.emailDomain ?? <span className="muted">public</span>}</td>
                  <td>{org.allowMembers ? "yes" : "no"}</td>
                  <td>{org.memberCount}</td>
                  <td>{org.pendingCount}</td>
                  <td>{org.applicationStatus ?? "—"}</td>
                  <td>{org.agreementAccepted ? "accepted" : "—"}</td>
                  <td>{org.payoutStatus ?? "—"}</td>
                  <td>{new Date(org.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="error-box">{organizations.message}</p>
        )}
      </section>
    </>
  );
}

function Requests({ requests }: Readonly<{ requests: readonly PartnerRequest[] }>) {
  if (requests.length === 0) return <p className="muted">No requests waiting.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Person</th>
          <th>Kind</th>
          <th>Organization</th>
          <th>Application</th>
          <th>Decide</th>
        </tr>
      </thead>
      <tbody>
        {requests.map((r) => (
          <tr key={r.userId}>
            <td>
              {r.name}
              <br />
              <span className="muted">{r.email}</span>
              <br />
              <span className="muted">{new Date(r.requestedAt).toLocaleString()}</span>
            </td>
            <td>{r.kind === "join" ? "join request" : "new partner"}</td>
            <td>
              <Link href={`/organizations/${r.organizationId}`}>{r.organizationName}</Link>
              <br />
              <span className="muted">{r.emailDomain ?? "public domain"}</span>
            </td>
            <td>{r.applicationStatus ?? "—"}</td>
            <td>
              <ActionForm action={acceptRequest} submit="Accept" hidden={{ userId: r.userId }}>
                {r.kind === "partner" && <AllowMembersSelect keep="choose (required)" />}
                <RoleSelect optional />
              </ActionForm>
              <ActionForm action={declineRequest} submit="Decline" tone="danger" hidden={{ userId: r.userId }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
