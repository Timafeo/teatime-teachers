# Contract: AI Powered Grading

The personal key calls the provider from the browser. These routes are the school run, plus the personal usage note that carries counts only.

Secrets rejected on every body: `apiKey`, `password`, `vaultSecret`, `schoolKey`. The grade route also rejects `prompt`, `messages`, `instructions`, `steps`, `workflow`, and `output`. The usage route rejects those and also rejects `markScheme`, `studentWork`, `sheet`, `passes`, `answers`, and `schema`. A rejected body returns 400 with a plain error and does not change the school failure streak.

Sentences the teacher can see:

| Moment | Sentence |
| --- | --- |
| File is not a PDF | That file needs to be a PDF. |
| File is empty or too large | That file is empty. / That file is too large to keep. |
| Reading is underway | Reading the mark scheme. |
| Reading was kept | The mark scheme has been read. You can mark a student's work. |
| Reading found nothing usable | The mark scheme could not be read. |
| Pass is underway | Marking pass 2 of 3. |
| Pass was not kept | That pass could not be used. |
| No pass was kept | The work could not be marked. |
| Teacher stops the run | Marking stopped. |
| Replace a mark scheme that already has a sheet or passes | Replace the mark scheme? The questions and any marks will be cleared. |
| Export is blocked by a difference | Choose a mark for each question that differed. |
| Tool is not available | Your school has not connected this tool to your account. |
| Key cannot read a PDF | Pictures and files need an OpenAI key. |
| Chosen level cannot read a file | It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level? |

The hidden reading and marking wording is not one of these sentences and is not rendered.

## POST `/api/org/tools/grade`

One school-key call. The browser calls it once to read the mark scheme, then once for each pass. It does not send the hidden wording.

**Read**

```json
{
  "phase": "read",
  "provider": "openai",
  "level": "medium",
  "markScheme": { "filename": "paper.pdf", "dataUrl": "data:application/pdf;base64,..." }
}
```

**Mark**

```json
{
  "phase": "mark",
  "provider": "openai",
  "level": "medium",
  "markScheme": { "filename": "paper.pdf", "dataUrl": "data:application/pdf;base64,..." },
  "studentWork": { "filename": "script.pdf", "dataUrl": "data:application/pdf;base64,..." },
  "sheet": { "questions": [] }
}
```

`provider` is `openai`. `level` is `extreme`, `high`, `medium`, or `low`. Each file is a PDF data URL no longer than 8 million characters. `sheet` is required for `mark`, must be blank under [data-model.md](../data-model.md), and must be absent for `read`. A student file on a read is ignored and is not sent to the model.

**Responses**

| Status | When | Body |
| --- | --- | --- |
| 200 | The provider returned reply text | `{ "model": "gpt-4.1", "text": "{...}", "inputTokens": 100, "outputTokens": 80 }` |
| 409 | Nothing at the chosen level or below can read a file, and a stronger level can | `{ "increase": true, "level": "high" }` before any provider call |
| 400 | Bad phase, bad file, sheet that is not blank, replacement wording, or a secret field | `{ "error": "That request could not be sent." }` |
| 403 | The school has not allowed this tool for that teacher | `{ "error": "Your school has not connected this tool to your account." }` |
| 502 | The provider call failed, or the reply was empty or longer than 100,000 characters | `{ "error": "The mark scheme could not be read." }` for `read`, `{ "error": "That pass could not be used." }` for `mark` |

`text` is the reply with its ends trimmed. It is not repaired, not collapsed, and not cut down to a shorter string. The page, not this route, decides whether `text` is the locked sheet. A 200 whose text is not the sheet does not move the failure streak. A 502 moves it by one. A 400 or 409 does not.

The route writes one usage row for a 200 or a 502: `toolId` `ai-grading`, token counts when the provider sent them, no papers and no marks. A 409 writes nothing.

## POST `/api/org/tools/usage`

Unchanged except `toolId` `ai-grading` is accepted even though it has no text workflow. A personal run posts counts after each provider call.

```json
{
  "toolId": "ai-grading",
  "provider": "openai",
  "connectionId": "…",
  "model": "gpt-4.1-mini",
  "inputTokens": 100,
  "outputTokens": 80,
  "status": "completed"
}
```

`status` is `completed` or `failed`. A body that includes a paper, a sheet, or marks returns 400 and writes nothing.

## Personal provider call

Not an HTTP route of this app. The browser uploads the PDF bytes and sends the hidden wording for that phase plus, on a pass, the blank sheet. The request does not include a previous pass. The reply is judged with the same sheet rules as a school `text`. Token counts from that call are the usage body above.

## Download

No route. The browser builds `ai-powered-grading.docx` from the selection in [data-model.md](../data-model.md) and downloads it. The control stays disabled, with "Choose a mark for each question that differed.", until every path has a selection.
