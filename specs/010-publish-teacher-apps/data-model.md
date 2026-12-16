# Data Model: Publish Teacher Apps

New tables in `packages/db/sql/0015_published_pages.sql`. Usage stays the existing `usage_events` row and gains no text columns.

## Published page

A page the teacher described, or later a page they uploaded.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | Private id | Uuid. Used on the teacher website. |
| publicId | Address on the published website | Unguessable. The path is `/p/{publicId}`. Not the teacher session. |
| ownerUserId | The teacher who owns it | Required. |
| organizationId | The school whose plan and key apply | Required. |
| title | Name the teacher sees | Plain text, at most 120 characters. |
| sourceHtml | The page source | At most 500,000 characters. A generated page either calls `teatime.ask` or does not call AI. It must not name a provider host. |
| purpose | What visitor answers are for | Required before answers can be turned on. At most 2,000 characters. Not replaceable from `ask`. |
| answersEnabled | Whether visitors may ask | False until a purpose and a usable power level are saved. |
| powerLevel | The teacher's chosen level | `extreme`, `high`, `medium`, or `low`. `ask` cannot raise it. |
| audience | Who may open it | `public` or `class`. |
| classId | The class, when the audience is `class` | Required for `class`. Empty for `public`. |
| keepWork | Whether visitor exchanges are kept | Default false. |
| status | Draft, live, or withdrawn | See the states below. |
| sourceKind | How the source arrived | `described` in the first slice. `uploaded` in the second slice. |
| createdAt, updatedAt | Times | Set by the server. |

### States

| State | Serving | Next |
| --- | --- | --- |
| Draft | The unguessable address opens on the published host for whoever has the link. It is not listed as a public launch. | Publish moves it to live. |
| Live | A public page opens for any visitor. A class page opens after the current code. | Withdraw moves it to withdrawn. A save of new source stays live. |
| Withdrawn | The address does not open the page. | Publish moves it back to live. |

On the hosted product, a live or draft page is served only while that school's `school_plan` status is `active`. Another status does not change `status`. It stops serving. When the plan is `active` again, a live page is served again. `BILLING_ENABLED=false` does not read the plan.

## Class

A named group and a code, created before a page has to use it.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | Private id | Uuid. |
| organizationId | The school | Required. |
| ownerUserId | The teacher | Required. |
| name | The class name | Plain text, at most 80 characters. |
| code | The current code | 8 characters from an alphabet without ambiguous glyphs. Only `codeHash` is stored. Replacing the code deletes class entries. |
| createdAt | Time | Set by the server. |

A class code is not a key and not a teacher sign-in. Sharing the current code shares the audience.

## Class entry

Not a teacher sign-in. The class stores `codeHash` only. After the current code is accepted, the published host sets an httpOnly cookie named `teatime_class`. The cookie value is random. Its hash is stored here. Replacing the class code deletes these rows.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | Entry id | Uuid. |
| classId | The class | Required. |
| tokenHash | Hash of the cookie value | The cookie value is not stored. |
| createdAt | Time | Removed when the teacher replaces the code. |

## Allowance

| Field | Meaning | Rule |
| --- | --- | --- |
| pageId | The page | Required. |
| period | Calendar month | `YYYY-MM` in UTC. |
| usedCount | Answers produced this month | Increases by one only when `answered` is true. The cap is 200. |

The teacher is shown "200 answers this month" before a page with answers goes live.

## Visitor exchange

Written only when `keepWork` is true and an answer was produced.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | Exchange id | Uuid. |
| pageId | The page | Required. The teacher who owns the page may read it. Another page may not. |
| input | The visitor's words | At most 8,000 characters. |
| answer | The fields returned | JSON object of strings. Not written to `usage_events`. |
| createdAt | Time | Set by the server. |

Leaving a page when `keepWork` is false leaves no exchange row.

## Uploaded file

Second slice. The first slice does not accept these rows.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | File id | Uuid. |
| pageId | The page | Required. `sourceKind` becomes `uploaded`. |
| path | Path inside the page | No `..`. HTML, CSS, or JS only. |
| body | The file text | Counted toward the 500,000 character cap for the page. |
| contentType | `text/html`, `text/css`, or `text/javascript` | Set from the extension. |

Uploading does not insert a key into `body`.

## Ask fields

Not stored. Sent on the call.

| Field | Rule |
| --- | --- |
| input | Required string, 1 to 8,000 characters. |
| fields | Optional. At most 8. Each `name` is letters, numbers, and spaces, 1 to 40 characters. Each `description` is at most 120 characters. Omitted means one field named `text`. |

## Validation shared by every write

Reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. Reject `purpose` or `level` on `ask`. Do not write those values.
