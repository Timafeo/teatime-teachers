# Research: Publish Teacher Apps

## Second website

**Decision**: One Next process serves both sites. A request may return page source only when its host is `PUBLISHED_ORIGIN`. Locally that is `http://localhost:3002`. The teacher site stays `http://localhost:3000`. Egress stays `http://localhost:3001` and is not a public origin. The public deployment uses a second registrable site name on the same machine, not a subdomain of the teacher site. The teacher session cookie `teatime_session` stays host-only, with no Domain attribute, so it is not sent to the published host.

**Rationale**: A different port is a different origin on a local machine. A different registrable site stops a published page from submitting the teacher's login cookie. A second process or a second IP is unnecessary. Port 3001 is already the private egress worker.

**Alternatives considered**: A second IP address. A subdomain such as `apps.` under the teacher site. Serving the preview inside the teacher site. All three were rejected. The subdomain is still the same site to the browser, so a form there can carry the teacher cookie. The preview inside the teacher site is the hole the second site exists to close.

## Paid hosting and a school-run copy

**Decision**: One container runs Postgres, egress, and the web process. `docker-compose.school.yml` publishes only port 3000 today. Postgres and egress bind to `127.0.0.1` inside the container. Published pages, when built, are a second published port on this same container, not a second image. Hosted mode reads the existing `school_plan` subscription. Status `active` may draft, preview, publish, and serve. Any other status, including `paused`, does not serve the page and does not accept a new draft. The page row stays. If the plan becomes `active` again, a live page is served again. School-run mode is `BILLING_ENABLED=false`, the name already in `.env.example`. That mode does not read the subscription. It still requires the school's central key before `ask` can answer. This feature does not add a Stripe checkout. The container generates `EGRESS_AUTH`, `EGRESS_SEAL_SECRET`, and the database password into the volume on first start when they are not provided. Replacing the volume makes saved school keys unreadable. A public host sets `APP_ORIGIN` to its `https://` address and terminates TLS in front of the container.

**Rationale**: The product already marks a school plan `active` or `paused`. The constitution already says a school-run copy has billing off and must not contain the Stripe secret. Ending payment stops serving, which is the rule the owner chose, without deleting the teacher's work.

**Alternatives considered**: Leaving unpaid pages online and only stopping AI. Deleting pages when payment ends. Adding a new checkout in this feature. All three were rejected.

## The ask helper

**Decision**: The published host serves `/ask.js`, which defines `window.teatime.ask`. A page calls `ask({ input, fields })`. The script posts to `/p/{publicId}/ask` for the page that loaded it. `fields` is a list of `{ name, description }`, at most 8. If `fields` is omitted, the reply uses one field, `text`. The address identifies the page. The body cannot name another page. The server loads the saved purpose and power level. It ignores `purpose` and `level`, and rejects the request when `apiKey`, `password`, `vaultSecret`, or `schoolKey` is present. The web server calls the existing egress `POST /complete` with a JSON schema whose properties are the requested field names, each a string. The reply is always:

```json
{ "answered": true, "answer": { "score": "4", "comments": "Clear working." }, "reason": null, "model": "quiet" }
```

or

```json
{ "answered": false, "answer": null, "reason": "This page has reached its answers for this month.", "model": null }
```

`model` is present only for the quiet info control. It is not part of the sentence. A generated page is saved only when its source calls `teatime.ask` or does not call AI at all. A generated page whose source contains `api.openai.com`, `generativelanguage.googleapis.com`, or another provider host is refused.

**Rationale**: Uploaded tools and generated tools need one function and one outer shape. Letting the page name the fields supports a grader without a second call. Keeping the purpose on the server stops the page from spending the school key on a replacement instruction. Egress already accepts a schema on `/complete`, so no new egress route is required.

**Alternatives considered**: One text blob for every tool. A schema saved only at publish time, so a later call cannot ask for different fields. A second helper for structured replies. All three were rejected. The owner chose one helper whose reply can carry the fields the page asked for.

## Allowance

**Decision**: Each live page may answer 200 times in a calendar month. The teacher sees "200 answers this month" before publish. The count is a row, not a usage event. When it is used up, `ask` returns `answered: false` and the page stays open. The next month starts a new count.

**Rationale**: The specification requires a visible limit and leaves the number to planning. 200 is enough for a class activity and small enough that one public page cannot drain the school key unnoticed.

**Alternatives considered**: An unlimited page. A per-school pool with a new settings screen in this slice. Both were rejected for the first slice.

## What is stored

**Decision**: The page source is a Postgres text column, at most 500,000 characters. Kept visitor exchanges are rows only when the teacher set `keepWork`. Otherwise the input and the answer are not written. Usage records the owning teacher, the school, provider, model, token counts, and status. It does not record `input` or `answer`. Class entry is a separate httpOnly cookie on the published host, named `teatime_class`, and it is not the teacher session.

**Rationale**: One database backup covers the pages. Usage already forbids prompt and output text. A separate cookie cannot be confused with `teatime_session`.

**Alternatives considered**: Files on disk outside Postgres. Reusing the teacher session as proof a visitor belongs to a class. Both were rejected.

## Design on the teacher's screen

**Decision**: With a personal key, the browser drafts the page through `@teatime/client-ai` and then saves the source. The save request does not include the key. With the school key, the browser sends the teacher's description once, and the web server drafts through egress. The description is not stored in usage. The preview address is on `PUBLISHED_ORIGIN` and works for a draft only with an unguessable public id. The teacher website shows the link and never the source.

**Rationale**: This matches the existing split between a personal key and a school key. The unguessable id lets the teacher preview on the published site without putting the teacher session on that site.

**Alternatives considered**: Drafting every page on the school key, including for a teacher who is designing with a personal key. Previewing in an iframe on the teacher origin. Both were rejected.

## Upload slice

**Decision**: The first slice stores one HTML document on the page. The second slice adds files with a path, a body, and a content type, served from the same published host. Those files receive the same `/ask.js`. The upload does not rewrite the file to insert a key. An unpaid hosted school cannot upload. `tasks.md` will order this after the first slice.

**Rationale**: The owner asked for upload later, and for the helper to be settled so those files can call it. Putting the file table in the same migration avoids a second shape for `ask`.

**Alternatives considered**: Building upload in the first slice. A different helper for uploaded files. Both were rejected.
