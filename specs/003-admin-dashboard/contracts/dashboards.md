# Contract: Dashboards

## Admin list

Route: `/admin`

Visible only when the signed-in account's privilege is Teatime admin. Anyone else is sent to the tools page.

Each row shows the account email, the display name when it exists, the privilege in the words Teacher, School manager, or Teatime admin, and the school name or "No school."

The privilege control submits one of `teacher`, `school_manager`, `teatime_admin`. Changing it writes an audit row with action `privilege_change`, the email as the target, and the before and after words.

When the new privilege is School manager and the account has no school, the form also requires a school name, 2 to 80 characters. That creates the school and the membership and writes `membership_change`.

Organizational access for a school is a control labeled Active or Paused. Changing it writes `access_change`. It does not start a payment.

No row contains an input whose value is a key, and the page does not request connection ciphertext.

## Audit

Route: `/admin/audit`

Same visibility as the admin list. Newest first. Each line shows the time, the actor's email, the action in plain words, the target, and the before and after values when present. The page has no key column.

## School manager

Route: `/school`

Visible only when the privilege is School manager and the account has a school. Anyone else is sent to the tools page.

The page shows that school's teachers, a text box for subject (max 80) and grade (max 40), and remove. Adding a teacher asks for an email of an existing account that has no school. Saving subject or grade, adding, and removing write `membership_change` or `role_assignment` for the subject and grade.

When `org_key_fail_streak` is 3 or more, a notice reads: "The organizational key is failing." The key is not on the page.

Replacing the key uses a write-only field. After a successful save the field is empty and a line reads: "The organizational key was replaced." The response body does not contain the key.

## Assignment

Route: `/admin/tools`

The admin names a tool for one school (name 2 to 80 characters) and assigns it. The assignment form has the tool, optional subject, and optional grade. Leaving both blank assigns the whole school. Saving writes `tool_assignment`.

A teacher sees an assigned tool on the tools page and can open `/tools/org/{id}`. That page shows the name and the sentence "This tool does not have a form yet." It does not show hidden instructions, because there are none.

## Navigation

The header shows Admin only for a Teatime admin and School only for a school manager.
