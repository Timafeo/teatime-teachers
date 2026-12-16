# Data Model: Upload Teacher Files

No new table and no new SQL file. A chat file uses the message part that already stores a generated file. A tool file is not stored.

## Pending attachment

Page state on the chat composer, the report card form, and a saved custom tool. It is not sent to the database until a chat message is saved.

| Field | Rule |
| --- | --- |
| Display name | The teacher's file name, sanitized the same way a stored chat name already is. At most 80 characters. |
| Stored name | The display name, made unique among the files on this send. A second `notes.docx` is `notes-2.docx`. |
| Kind | One of Word, spreadsheet, slides, PDF, plain text, PNG, JPEG. |
| Bytes | The file the teacher picked. Refused when the data URL would exceed 8 million characters or the bytes exceed about 5.5 MB. An empty file is refused. |
| Count | At most five on one send. A sixth is refused. The first five stay. |

Removing one pending attachment does not change the others. Leaving a tool page drops the list. Leaving a chat drops the list only for files that were not sent. Sent files are on the message below.

## Chat message

Existing conversation and message rows. This feature changes the user-message limit, not the columns.

| Field | Rule |
| --- | --- |
| Author | `user` for a teacher's attachment. An assistant message is unchanged. |
| Parts | 1 to 6. Zero or one text part for the teacher's words. Then one part per attached file, at most five. |
| Picture part | Kind `image`, a PNG or JPEG data URL, a filename, and a media type. |
| Document part | Kind `text`, a data URL, a filename, and a media type. The filename is what makes it a file rather than a written sentence. |
| Model | Empty on the user message. The assistant reply keeps the model that wrote it, for the existing quiet info control. |

A later visit loads these parts and can download each filename. An assistant-made file on an older message is not renamed or replaced.

The five most recent user files in the conversation are the ones a later reply may send to the provider again. Older user files stay stored.

## Tool visit

Not a stored record.

| Field | Rule |
| --- | --- |
| Fields | The report card fields, or the custom tool's fields. Required fields stay required. A file does not fill a field and does not replace typed text. |
| Attachments | The pending list for this visit. |
| Result | The written result already shown on the page. It stays unsaved. It does not become a chat message. |

## Usage event

Existing `usage_events` row. No new column.

| Field | Rule |
| --- | --- |
| Who, tool, provider, model, status | Recorded as they are for a school chat picture or for a custom-tool run. |
| File, prompt, reply | Not recorded. |

A school chat read writes one chat usage row. A custom tool keeps the usage post it already makes, still without the file. A refusal before the provider is called does not write a row and does not change `organizations.org_key_fail_streak`.

## School failure streak

Existing `organizations.org_key_fail_streak`. A school read that the provider fails increments it by 1. A school read that returns text sets it to 0. A personal read does not change it. A Grok refusal, a power-level refusal, a bad file, and a microphone or voice event do not change it.
