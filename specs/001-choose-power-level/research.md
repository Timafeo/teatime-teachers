# Research: Choose Power Level

## Routing call

- **Decision**: The orchestrator is one non-streaming Chat Completions call from the browser. The body sets `stream` to false and `response_format` to the strict JSON schema in [contracts/orchestrator-decision.schema.json](./contracts/orchestrator-decision.schema.json). The model is `chooseModel(ids, "low", textGeneration)`. The call sends a short system instruction plus the current conversation, and the decision applies to the latest teacher message.
- **Rationale**: Strict JSON schema is the guarantee that a successful response has `understood` and `parts` in the form the tool can run. The key stays in the browser, which keeps principle II. Low is the level the spec requires for this call. Recent turns let a follow-up such as "now put that in a document" refer to the conversation.
- **Alternatives considered**: Keyword matching misses ordinary teacher phrasing. A free-form sentence would need another guess. Sending the prompt to the Teatime server would put the personal key, or the prompt, on the server. Raising the router to Medium when Low has no text model would break the Low rule. If Low cannot answer in the schema, the retry rule below already becomes a written reply.

## Unclear versus a broken decision

- **Decision**: `understood: false` is a usable decision. The tool produces a written reply from the teacher's original message and does not ask again. `understood: true` with an empty `parts` array is the same unclear outcome. A response that is not JSON, misses a required field, uses a kind outside `reply`, `picture`, and `file`, or comes back as an HTTP or network error is a broken decision. Broken decisions are attempted up to 3 times. The teacher sees no count and no explanation of the attempts. After the third failure, the message is a written reply at the chat tool's saved level. A broken decision never becomes a picture or a file. Duplicate kinds keep the first instruction.
- **Rationale**: The spec separates "does not understand" from "fails the fixed form." An explicit `understood` flag lets a successful schema response take the text path immediately. Retrying a valid "I am unsure" answer would only delay that reply.
- **Alternatives considered**: Treating every non-picture response as a schema failure would retry clear written questions. Showing an error after three failures would block an ordinary question that the spec says should still be answered as text.

## When each part may run

- **Decision**: After a usable decision, each part is checked with the chat tool's saved level. `chooseModel` supplies the model at that level or the strongest weaker level that has the capability. A part with no model at that level or below is blocked. The weakest level that can do every blocked part is the strongest of those parts' individual minimum levels. If any blocked part has no level at all, Yes is not offered. The dialog in [contracts/power-increase-dialog.md](./contracts/power-increase-dialog.md) appears before any part call. The power picker is disabled from Send until the request finishes or the teacher chooses No.
- **Rationale**: Checking before generation means Yes can run every part, including a written reply, at the new saved level. Disabling the picker keeps an in-flight request on the level it started with, except for the consented change.
- **Alternatives considered**: Generating the written reply before the dialog would leave that reply at the old level after Yes. A silent step up would spend a stronger model without consent.

## What the teacher sees for several parts

- **Decision**: Chat has one Send button. The picture and file buttons are removed. Parts run in the decision's order. A reply is one assistant message. A picture is one assistant message. A file call is one assistant message containing its short note and the real file. Each of those messages stores the model that produced it and shows that model only on its info control. The router is not shown and is not stored. A provider error on one allowed part is a plain error for that part, and later parts still run. The dialog is not opened again for that error.
- **Rationale**: One assistant message per producing call matches the current `messages.model` column and gives each visible part its own info control. File generation already returns a real file plus a short note from the same model.
- **Alternatives considered**: One message with several models would need a new column on each part. Stopping the remaining parts after one provider error would drop work the teacher already asked for and that the level can do.

## Report card and the try page

- **Decision**: The report-card form does not call the router. It still requests a written comment at that tool's saved level. If no model at that level or below can write, it uses the same dialog with Yes and No only. The try page is not linked as a teacher tool and stays out of this feature.
- **Rationale**: The spec keeps the report-card form as a written comment with its own remembered level. The try page is a developer probe, not one of the three teacher areas.
- **Alternatives considered**: Routing the comment form could turn a comment into a picture. Rebuilding the try page would widen the feature past the spec.

## Data and admin scope

- **Decision**: No new table. `openAiPowerRules` remains the editable assignment. This feature does not add a scheduled job, an admin screen, or server-side storage of the routing decision.
- **Rationale**: Principle IV already requires the assignment to be data the teacher does not see. The constitution defers the admin re-sorter until after the admin dashboard. Storing the decision would store prompt-derived content that the product does not need.
- **Alternatives considered**: A preference table would make the level follow the account to another browser. The spec's remembered level is satisfied by the current browser storage, and cross-device storage was not requested.
