# Data Model: Choose Chat Files

No new table. A teacher file gains one label. The choice made for a single send is not stored.

## Chat file

A message part the teacher attached. Unchanged, except for the label.

| Field | Rule |
| --- | --- |
| Where it lives | A user message part with a filename and a data URL, as a chat file already does. |
| Who it belongs to | The teacher message. An assistant file is not a candidate and is not labeled. |
| Size | A data URL longer than 8 million characters is still refused before send. |

## File description

One nullable column on that part.

| Field | Rule |
| --- | --- |
| `file_label` | Null until the first successful label. Then one sentence, clipped to 240 characters. |
| Written | Once, when the part has a filename, a data URL, and a null label. |
| Not written | An assistant part, a part that already has a label, or a label call that failed. |
| Shown | Nowhere a teacher can read it. Not in the message, beside the file, in a control, in the download name, or in the reply. Opening the file is unchanged. |
| Contents | The kind of document. Not the student's answers, a score, or a name. The local excerpt used to ask for a label is not stored. |

SQL file: `packages/db/sql/0012_file_label.sql`.

## Chosen files

Page state for one file-reading or file-creating send. Not a stored record.

| Field | Rule |
| --- | --- |
| Always | Every teacher file on the latest user message, in attach order. |
| Candidates | Earlier teacher files in this chat that have a filename and a data URL. Each candidate is offered as its part id, filename, and label. |
| Chosen earlier | The ids returned by the choice call, in the returned order, while the total remains at most five. |
| No room | When the latest message has five files, the candidate list is not sent and no earlier file is added. |
| Choice failed | The latest files only. |
| Not chosen | Left on their original messages. Their bytes and their labels are not included in the provider read. |

Picture turns do not build this set. They keep the picture sources they already use.

## Usage and the school failure count

A school label call or a school choice call that reaches the provider writes one `usage_events` row: tool `chat`, provider `openai`, the model, status, and token counts when the provider returns them. The row has no label, no file, no prompt, and no reply. A personal call writes no school usage row.

A skipped label, a failed label, a failed choice, a Grok refusal, and a power-level refusal do not change `organizations.org_key_fail_streak`. The file read or file creation that uses the chosen files follows the streak rule that read or creation already has.
