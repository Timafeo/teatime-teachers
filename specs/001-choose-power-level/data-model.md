# Data Model: Choose Power Level

## Power level

One of `extreme`, `high`, `medium`, `low`. Extreme is strongest. Low is lightest.

The ordered list lives in `packages/client-ai/src/power-level.ts`. Teacher-facing labels are Extreme, High, Medium, and Low.

## Tool power choice

The level one teacher last chose for one tool in this browser.

| Field | Rule |
| --- | --- |
| Teacher | Current signed-in user id |
| Tool | `chat` or `report-card` |
| Level | A power level. Missing or invalid stored values resolve to `medium` |
| Storage key | `teatime-power:${userId}:${toolId}` in `localStorage` |

Chat replies, pictures, and files share the `chat` choice. A conversation and a chatbot do not keep a separate choice. A change during a request applies to the next request, except Yes on the consent dialog, which updates this choice and the request that opened the dialog.

## Model power assignment

Hidden placement of each usable model into exactly one power level, plus the capabilities that model has.

| Field | Rule |
| --- | --- |
| Model id | Provider model id |
| Level | First matching entry in `openAiPowerRules`, otherwise `medium` |
| Capabilities | From `openAiCapabilities`. A model with neither text, image, nor file capability is not assigned and is never chosen |
| Teacher visibility | The teacher never sees this list |

Editing the rule list changes later choices. It does not change the four labels. This feature does not add a scheduled rewrite of the rules.

`chooseModel(ids, selected, capability)` returns the preferred model at `selected` with that capability, or at the strongest weaker level that has it. It returns an empty result when none do. It never returns a model from a stronger level.

The weakest level that covers a set of blocked parts is the strongest of those parts' individual minimum levels. A part that no level can do has no minimum. Yes is unavailable when any blocked part has no minimum.

## Orchestrator decision

The fixed decision for one chat send. It is held in memory for that send and is not written to Postgres.

| Field | Rule |
| --- | --- |
| `understood` | Boolean. `false` means the message is a written reply and the decision is not retried |
| `parts` | Array. Each item has `kind` (`reply`, `picture`, or `file`) and `instruction` (a non-empty string for the part call) |
| Empty parts | Treated as unclear even when `understood` is true |
| Duplicate kinds | The first instruction for that kind is kept |
| Broken decision | Not this object. Retry up to 3 attempts, then a written reply |
| Producer | The Low text model chosen for the call. It is not shown and is not stored as a response |

The schema is [contracts/orchestrator-decision.schema.json](./contracts/orchestrator-decision.schema.json).

### State of one chat send

1. **Routing**: ask for a decision at Low.
2. **Unclear**: produce one written reply at the saved chat level. Stop routing.
3. **Broken**: return to Routing until 3 attempts have failed, then produce one written reply.
4. **Ready**: parts are known. Check each part against the saved level.
5. **Consent**: at least one part is blocked and every blocked part can be done at some stronger level. Wait for Yes, No, or, when at least one part is possible now, continue-without.
6. **Impossible**: a blocked part can be done at no level. Yes is absent. Continue-without remains when another part is possible. When nothing is possible, show a plain explanation and stop.
7. **Running**: call the provider for each remaining part at the level captured for this send. Persist each visible assistant message with the model that produced it.
8. **Stopped**: No, or nothing possible. The saved level is unchanged and no part is generated.

## Chat message

Existing Postgres message. This feature adds no column.

| Field | Rule |
| --- | --- |
| Author | `user` for the sent message. `assistant` for each produced part |
| Parts | Text, image data URL, or a file data URL with its filename. A file message may also contain the short note from that same call |
| `model` | Null on the teacher message and on older assistant messages. On a new assistant message, the model id that produced that message |
| Info control | Shown only when `model` is present. Hover or focus reveals "Made with {model id}" |

A reply, a picture, and a file from one send are separate assistant messages when they come from separate calls. The file note and the file stay together because one call produces both.

## Report-card request

Not stored. One written comment at the report-card power choice. No orchestrator decision. The consent dialog has Yes and No only, because the form has one part.

## Validation

- A stored level outside the four values is ignored and the tool shows Medium.
- An instruction is trimmed. A blank instruction is a broken decision.
- Image and file data URLs stay within the current size cap. Over-cap results use the current plain failure for that part.
- The server continues to reject a body that contains `apiKey`, `password`, or `vaultSecret`.
