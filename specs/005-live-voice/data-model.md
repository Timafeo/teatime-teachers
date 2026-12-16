# Data Model: Live Voice

No new table and no new column. Spoken chat uses the message text the app already stores. A form's voice turn is not stored. The sound of a turn is not a field on any row.

## Spoken chat exchange

One user message and one assistant message in the existing conversation.

The user message is the transcript, kind `text`. It has no audio part.

The assistant message stores the model that wrote the reply. Its text part is the reply the teacher also heard. A picture or file from that same turn uses the parts chat already stores for a typed message. Nothing in the message is the recording or either key.

Reopening the conversation reads those text parts. There is no control that plays the old sound.

## Tool voice turn

Page state only. It remembers that voice is on, the fields as they were when the turn started, and the updates applied this turn. Leaving the page or ending voice drops that state.

An update has a field id, a value, and `replace`. The page applies it only when the field was empty at the start of the turn, or when `replace` is true and the transcript asks for a change. A required field that is still empty blocks submit.

The report-card comment and a custom-tool result stay on the page for this visit, as they do today. This feature does not save them.

## Speech models

No stored catalog. The key's model list is read the way chat already reads it. Live voice is a capability of model ids containing `realtime` or `gpt-live`. Whisper, transcribe, and `tts` ids do not have it. Current Grok ids do not have it. Speak is shown only when one of those live models sits at the selected power level. The blanket power rule that treats every name containing `live` as Low does not apply to these models.

The saved power level stays in this browser, per teacher and per tool, as it does today. A consented increase writes that same browser value. The server does not store the level. A quiet step-down does not write it.

## School key

An existing school connection. The stored fields are ciphertext and nonce. The raw key is not a field. Voice may use it only when that teacher's active choice includes that school provider and the school's access is active. Personal voice does not read this row.

## Usage

One existing `usage_events` row for a live session that reached the provider.

| Field | Voice value |
| --- | --- |
| Tool | `chat`, `report-card`, or `custom:` plus the tool id |
| Provider | The selected key's provider |
| Model | The live model that held the session |
| Tokens | The counts the provider reported, or empty |
| Status | `completed` or `failed` |

The row has no recording, transcript, reply, or key. A written chat reply or a tool run keeps the usage row it already writes. That row is not replaced by the voice rows.

## Failure flag

`organizations.org_key_fail_streak` is unchanged as a column.

| Event | Streak |
| --- | --- |
| Speak hidden, or the microphone is refused | Unchanged |
| One school live session that speaks or transcribes and then closes cleanly | Set to 0 |
| One school live session that cannot open, or drops because the provider fails | Add 1 |
| Streak reaches 3 | School page shows "The organizational key is failing." |
| A later successful school run | Set to 0, flag clears |

A dropped session counts as one failure. Words already shown stay on the page.
