import { PARTNER_ROLES } from "@melp/contracts";

/** Partner role choice; `optional` adds "API default". Native select: this is a throwaway test tool, not the portal. */
export function RoleSelect({ value, optional = false }: Readonly<{ value?: string; optional?: boolean }>) {
  return (
    <label>
      Role
      <select name="role" defaultValue={value ?? ""}>
        {optional && <option value="">API default</option>}
        {PARTNER_ROLES.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Allow more members: yes / no, or (with `keep`) leave unchanged / not sent. */
export function AllowMembersSelect({ keep }: Readonly<{ keep: string }>) {
  return (
    <label>
      Allow members
      <select name="allowMembers" defaultValue="">
        <option value="">{keep}</option>
        <option value="true">yes</option>
        <option value="false">no</option>
      </select>
    </label>
  );
}
