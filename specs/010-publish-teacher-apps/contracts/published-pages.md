# Contract: Published Pages

The teacher website is `http://localhost:3000`. The published website is `http://localhost:3002` locally, and `PUBLISHED_ORIGIN` in any other run. Egress is not in this contract. The web server calls the existing egress `POST /complete`.

A route that serves page source or answers `ask` returns 404 on the teacher host. Teacher routes return 404 on the published host.

Secrets rejected on every body: `apiKey`, `password`, `vaultSecret`, `schoolKey`. A rejected body returns 400 with a plain error and does not call egress.

Hosted mode serves and creates pages only when that school's `school_plan` status is `active`. Otherwise the published address returns the closed page below, and the teacher routes return 403. `BILLING_ENABLED=false` skips that check.

## Published page

`GET /p/{publicId}` on the published host.

| Status | When | Body |
| --- | --- | --- |
| 200 | Draft or live, the audience check passes, and the hosted plan is active or billing is off | The page source, `Content-Security-Policy` with `connect-src 'self'` and no teacher origin, plus the script `/ask.js`. |
| 401 | The page audience is `class` and the `teatime_class` cookie does not match the current code | A plain page that asks for the class code. |
| 404 | Unknown id, withdrawn, or the request host is the teacher website | `{ "error": "This page is not available." }` |
| 403 | Hosted mode and the school plan is not `active` | A plain page: "This page is closed." The teacher's source is not included. |

The response does not include a key, the purpose text, or the teacher session cookie.

## Class code

`POST /p/{publicId}/enter` on the published host.

**Request**

```json
{ "code": "H4K7M2QP" }
```

| Status | When | Body |
| --- | --- | --- |
| 200 | The code matches the page's class | Sets `teatime_class` as an httpOnly cookie on this host only. `{ "opened": true }` |
| 403 | The code does not match, or the code was replaced | `{ "error": "That code does not open this page." }` |

The cookie is not `teatime_session` and has no Domain attribute.

## Ask

`POST /p/{publicId}/ask` on the published host. The address identifies the page. A body cannot name a different page. A caller can spend a page only when they could already open it: a public page, or a class page after the current code.

**Request**

```json
{
  "input": "The essay says the experiment failed because the lamp was cold.",
  "fields": [
    { "name": "score", "description": "A whole number from 1 to 5" },
    { "name": "comments", "description": "One sentence the student can use" }
  ]
}
```

**Reply shape**, always JSON:

```json
{
  "answered": true,
  "answer": { "score": "4", "comments": "Name the measurement you would add." },
  "reason": null,
  "model": "gpt-4.1"
}
```

`model` is for the quiet info control. A refusal:

```json
{
  "answered": false,
  "answer": null,
  "reason": "This page has reached its answers for this month.",
  "model": null
}
```

| Status | When | Body |
| --- | --- | --- |
| 200 | The call is allowed or refused for a reason the visitor can read | The shape above. Refusal reasons are the plain sentences for answers being off, no central key, the allowance, a missing class entry, a withdrawn page, or no model at the saved level or below. |
| 400 | Secret field, `purpose`, `level`, empty input, or more than 8 fields | `{ "error": "That question could not be sent." }` The shape above is not used, and egress is not called. |
| 403 | Hosted plan is not active | `{ "answered": false, "answer": null, "reason": "This page is closed.", "model": null }` |
| 404 | Request host is the teacher website, or the public id is unknown | `{ "error": "This page is not available." }` |

A 200 with `answered: true` increases the month's allowance by one and writes one usage row with token counts only. A refusal does not. An exchange row is written only when the page's `keepWork` is true and `answered` is true.

`/ask.js` defines `window.teatime.ask` as a function that posts this body to `/p/{publicId}/ask` for the page that loaded the script, and returns the JSON. It does not read or send a key.

## Teacher routes

These exist on the teacher host only. Each requires the teacher session. The response never contains a key.

### POST `/api/pages`

Creates a draft.

```json
{ "title": "Lamp lab", "description": "A page that asks the student what went wrong." }
```

| Status | When | Body |
| --- | --- | --- |
| 200 | The teacher may host | `{ "pageId": "...", "preview": "http://localhost:3002/p/..." }` |
| 403 | Hosted mode and the school plan is not active | `{ "error": "Hosting pages needs a paid school account." }` |

A personal-key draft is produced in the browser. This route then accepts `{ "pageId": "...", "sourceHtml": "<!doctype html>..." }` and saves it. A school-key draft sends only `description`. The server writes the source. Neither body may contain a secret field.

### POST `/api/pages/{pageId}`

Publishes, withdraws, or updates the audience, purpose, level, and `keepWork`.

```json
{
  "action": "publish",
  "answersEnabled": true,
  "purpose": "Help the student improve one lab claim.",
  "powerLevel": "medium",
  "audience": "class",
  "classId": "..."
}
```

`action` is `publish` or `withdraw`.

| Status | When | Body |
| --- | --- | --- |
| 200 | The page belongs to the teacher and the level can answer, or answers are off | `{ "status": "live", "address": "http://localhost:3002/p/..." }` |
| 409 | Answers are on and nothing at that level or below can answer | `{ "error": "Visitor answers cannot be turned on for this choice." }` No model name. |
| 400 | Answers are on and `purpose` is empty, or the source names a provider host | `{ "error": "Add what the helper is for before visitors can ask." }` |
| 403 | The teacher does not own the page, or the hosted plan is not active | `{ "error": "Hosting pages needs a paid school account." }` |

Before publish with answers on, the teacher UI shows "Visitors will get answers. 200 answers this month."

### POST `/api/classes`

```json
{ "name": "Tuesday lab" }
```

| Status | When | Body |
| --- | --- | --- |
| 200 | The teacher may host | `{ "classId": "...", "name": "Tuesday lab", "code": "H4K7M2QP" }` |
| 403 | Hosted plan is not active | `{ "error": "Hosting pages needs a paid school account." }` |

### POST `/api/classes/{classId}/code`

Replaces the code and deletes class entries.

| Status | When | Body |
| --- | --- | --- |
| 200 | The teacher owns the class | `{ "code": "Q8N3P6LR" }` |

## Second slice

`POST /api/pages/{pageId}/files` accepts HTML, CSS, and JS only. It is not part of the first validation pass. The published host serves those paths under `/p/{publicId}/`. They use the same `/ask.js` and the same closed-page rule. The file body is not given a key.
