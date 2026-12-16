# Data Model: School Chat Pictures and Files

No new table and no new column. School pictures and files use the message parts and usage rows the app already has.

## School OpenAI key

An existing school connection for provider `openai`, custody `school`, owned by the organization. The stored fields are ciphertext and nonce. The raw key is not a field on any row. The chat may use it only when that teacher's active choice is `openai:school` and the school's access is active.

Grok stays a text connection. This feature does not give it a picture or file capability.

## Chat result

One assistant message belongs to one conversation and stores the model that produced it.

A picture part has kind `image`, type `image/png`, and the data URL in the part text. It has no filename unless a file result happens to be an image.

A file part keeps the filename and the media type, and the data URL in the part text. The short sentence about the file is a text part on the same message. At most two file parts are kept. A part over the existing chat limit (data URL longer than 8 million characters, or about 5.5 MB) is not stored.

A written part is unchanged: kind `text` and the reply text.

Reopening the conversation reads these parts. Nothing in the part is the school key.

## Power level

The chat tool's saved level stays in this browser, as it does today. A consented increase writes that same browser value. The server does not store the level. A quiet step-down does not write it.

## Failure flag

`organizations.org_key_fail_streak` is unchanged as a column.

| Event | Streak |
| --- | --- |
| Orchestrator, chat namer, Grok media refusal, or declined power increase | Unchanged |
| One send whose visible school calls all succeed | Set to 0 |
| One send in which any visible school picture, file, or written call fails at the provider | Add 1 |
| Streak reaches 3 | School page shows "The organizational key is failing." |
| A later successful school send | Set to 0, flag clears |

A mixed send that writes successfully and then fails its picture counts as one failure. The written part remains in the conversation.

## Usage event

One existing `usage_events` row per visible part that reached the provider.

| Field | Rule |
| --- | --- |
| user | The signed-in teacher |
| organization | The school whose key was used |
| tool | `chat` |
| provider | `openai` |
| model | The model that produced the part, or empty on a provider failure before a model was known |
| tokens | Provider counts when reported, otherwise empty |
| status | `completed` or `failed` |

The row must not contain the request, the picture, the file, or the key. The orchestrator and the namer do not add a row.

## Validation

- The signed-in teacher must have `openai:school` available. Otherwise the media routes refuse and do not change the streak.
- The posted level is `extreme`, `high`, `medium`, or `low`.
- The server picks the model from that level downward for the part's capability. No model at or below that level means a plain refusal, no provider call, and no streak change.
- Picture and file routes accept provider `openai` only.
- Request text sent to the provider is capped at the existing 12,000 character chat limit.
- A body containing `apiKey`, `password`, `vaultSecret`, or `schoolKey` is rejected.
