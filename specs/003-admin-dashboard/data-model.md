# Data Model: Admin Dashboard

## User privilege and key choice

Extends `users`.

| Field | Constraint |
| --- | --- |
| privilege | Required. One of `teacher`, `school_manager`, `teatime_admin`. Default `teacher`. |
| key_choice | Required. One of `personal`, `organizational`. Default `organizational`. |

A missing or unknown privilege is treated as `teacher`. A missing or unknown key choice is treated as `organizational`.

## Membership

Extends `memberships`. Existing unique pair of organization and user stays.

| Field | Constraint |
| --- | --- |
| user_id | Unique across all memberships. One account, one school. |
| subject | Optional text, trimmed, 1 to 80 characters when present. |
| grade | Optional text, trimmed, 1 to 40 characters when present. |

Removing the membership removes that account from the school. It does not delete the account.

## Organizational access

Uses the existing `subscriptions` row.

| Field | Constraint |
| --- | --- |
| kind | `school_plan` for this feature. |
| status | `active` or `paused`. Any other status is not usable. |
| organization_id | The school. |

At most one `school_plan` row per school is read. The newest row wins if more than one exists. No Stripe id is required.

## School key

Uses the existing `connections` row.

| Field | Constraint |
| --- | --- |
| owner_type | `organization` |
| owner_id | The school id |
| custody | `school` |
| provider | `openai` |
| ciphertext, nonce | Required. Produced by egress. |
| wrapped_dek, kdf_salt, kdf_params | Empty. The teacher's vault does not wrap this key. |

Replacing the key updates that row's ciphertext, nonce, and `key_version`. The previous raw key is not kept in a column. Pages never select the ciphertext for a teacher or admin response.

## Failure streak

Extends `organizations`.

| Field | Constraint |
| --- | --- |
| org_key_fail_streak | Integer, default 0, never below 0. The flag is on when this is 3 or greater. |

A failed organizational written run adds 1. A successful one sets it to 0. Personal runs do not change it. A picture or file refusal in organizational mode does not change it.

## Audit record

Table `admin_actions`.

| Field | Constraint |
| --- | --- |
| id | UUID, required. |
| actor_user_id | Required. The admin or school manager who acted. |
| action | Required. One of `privilege_change`, `membership_change`, `key_rotation`, `tool_assignment`, `role_assignment`, `access_change`. |
| target_label | Required text, 1 to 160 characters. A recognizable name of what was touched, never a key. |
| before_value | Optional text, up to 80 characters. |
| after_value | Optional text, up to 80 characters. |
| created_at | Required timestamp. |

Rows are insert-only. No update and no delete in this feature. `key_rotation` stores the words "rotated" and the school name, not either key. No column exists for a prompt or a reply.

## Organizational tool

Table `organizational_tools`.

| Field | Constraint |
| --- | --- |
| id | UUID, required. |
| organization_id | Required. The school that owns the catalog entry. |
| name | Required, trimmed, 2 to 80 characters. |
| created_at | Required timestamp. |

No field for hidden instructions, form fields, or a private teacher owner.

## Tool assignment

Table `tool_assignments`.

| Field | Constraint |
| --- | --- |
| id | UUID, required. |
| tool_id | Required. An organizational tool. |
| organization_id | Required. Must match the tool's school. |
| subject | Optional, same limits as membership subject. Null means any subject. |
| grade | Optional, same limits as membership grade. Null means any grade. |
| created_at | Required timestamp. |

A teacher receives the tool when their membership school matches and, for each of subject and grade, the assignment value is null or equal to the membership value. Comparison is case-insensitive after trim.

## State

- Privilege starts as Teacher.
- Key choice starts as organizational, and the effective choice falls back to personal until the school key is usable.
- Failure streak starts at 0.
- An assignment remains when it matches nobody yet.
- Removing an assignment or a membership does not remove audit rows.

## Who can do what

| Actor | Can | Cannot |
| --- | --- | --- |
| Teacher | Use tools. Change the shared key choice. Open an assigned organizational tool page. | Open the full account list. Open another school's page. Change privileges, memberships, or assignments. |
| School manager | Everything a teacher can do, for their own school: members, subject, grade, key replacement, see the failure flag. | See another school. Read any key back. Open the full account list. |
| Teatime admin | List every account, change privilege, mark access active or paused, name an organizational tool, assign it, read the audit trail. | Read or recover a personal key or a school key. |
