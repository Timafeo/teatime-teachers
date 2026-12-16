# Data Model: Picture turns on the Responses API

A source picture and a changed picture still use the image part a chat already stores. The conversation gains the latest provider response id so the next turn can continue that response.

## Source picture

An image part already on a user message or an assistant message in this chat. It is also a picture carried by a stored provider response when that response can be continued.

| Field | Rule |
| --- | --- |
| Where it lives | A message part with kind `image` and a PNG or JPEG data URL, or the picture inside the stored Responses id. |
| Who made it | The teacher, when the part has a filename, or the assistant, when the part is a picture the assistant made. Both can be continued. |
| This send | Pictures attached to the latest user message, in attach order, up to five. They are sent as image inputs on this turn. |
| Continued turn | When the stored response id matches the selected key owner, the next turn sends that id and does not resend older pictures. |
| No usable id | The new attachments if any. Otherwise the single latest image part in the chat. When the words name more than one picture, the latest image parts, oldest first, up to five. |
| Size | A data URL longer than 8 million characters is not sent. The chat already refuses a new file that large. |
| Not a source | A document, a filename with no image bytes, or the label `Picture:`. |

The source message is not updated. A later picture is a new assistant message.

## Picture chain

One pair of fields on the conversation. Not a new table.

| Field | Rule |
| --- | --- |
| `provider_response_id` | The id of the latest successful Responses call for this chat. Null until the first such call. Replaced by each later success. |
| `provider_response_key` | `personal` or `school`, matching the key that created the id. Null when the id is null. |
| Reuse | The next OpenAI turn sends the id only when the selected key owner equals `provider_response_key`. |
| Key change | The other owner's id is ignored for that turn. The turn sends stored picture bytes instead, then a successful call replaces both fields. |
| Rejected id | If the provider rejects the id, that turn is retried once without it, using the stored picture bytes. A second failure is the failure sentence for that turn. |
| Not stored | The revised prompt, the teacher's words, and the picture bytes are not copied into these fields. The picture bytes stay on the message part. |

SQL file: `packages/db/sql/0011_conversation_response.sql`. Both columns are nullable text.

## Picture turn

Page state for one send. It is not a stored kind of edit, create, or look.

| Field | Rule |
| --- | --- |
| Use the Responses picture call | The chat has a picture, this send attaches one, a usable response id exists, or the orchestrator says this turn is a picture. The provider is OpenAI. |
| Stay on the written chat call | No picture is in the chat, none is attached, no usable response id exists, and the orchestrator does not say this turn is a picture. |
| Missing | The words refer to a picture and there is no attachment, no picture in the chat, and no usable response id. Nothing is called. The teacher sees "There is no picture to use." |
| Document | A document on this send still uses today's file read. That read is not this picture call. |

The chat model decides whether the Responses call returns words, a picture, or both. The page does not make that choice from a word list.

## Changed picture

A new assistant message. The source picture remains on its own message. Partial pictures shown while the call runs are not saved.

| Field | Rule |
| --- | --- |
| Parts | Zero or one image part with the final PNG or JPEG data URL, and zero or one text part when the model also wrote an answer. |
| Filename | Empty on a picture the assistant made. |
| Model | The image tool model on a picture. The chat model on a written answer. Shown only through the existing quiet info control. |
| Chain | A successful call updates `provider_response_id` and `provider_response_key`. |
| Failure | No image part is saved from a failed call. The page does not call the text-only picture endpoint. |

## Usage and the school failure count

Unchanged in shape. A school call that reaches the provider writes one `usage_events` row: tool `chat`, provider `openai`, the chat model, status, and token counts when the provider returns them. The row has no picture, no prompt, no reply, and no response id. A personal call writes no school usage row.

A missing picture, a Grok refusal, and a power-level refusal do not change `organizations.org_key_fail_streak`. A provider failure on the school Responses call increments it by one and a later success sets it to 0, once for that turn.
