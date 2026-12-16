# Contract: Choose Chat Files

The teacher page never sends a key. A personal OpenAI key calls the provider from the browser. A school key is opened only by egress. A label may be saved. File bytes may be sent to the provider for a label or for the teacher's request. The key may not. The choice call carries names and labels, not file bytes.

School routes require a signed-in teacher whose active school choice can be `openai:school`. They reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. A Grok provider is rejected with `400` and "Pictures and files need an OpenAI key." before the streak changes. A failed or skipped label, and a failed choice, do not change the streak.

## Personal label

For a Word file or a text file, the browser extracts the text it already can and calls the provider chat endpoint with the personal key. The instructions tell the model to answer with one sentence naming the kind of document, and not to include answers, a score, or a name. The excerpt is not saved.

For a PDF or another file the page cannot read, the browser uses the existing file read with the personal key and those same instructions. The model has `fileGeneration` and is at the selected level or below.

The sentence is clipped to 240 characters and saved with `POST /api/conversations/{conversationId}/messages/{messageId}/label`.

```json
{ "partId": "…", "fileLabel": "Mark scheme for a biology paper, with points per question." }
```

The route rejects `apiKey`, `password`, `vaultSecret`, and `schoolKey`. It stores the sentence on that part when the part belongs to this teacher and the label is still empty. It does not call the provider.

No suitable model, or a provider error, leaves the label empty. The teacher's request still runs. No usage row is written for a personal label.

## School label

`POST /api/org/chat/label`

A Word or text file sends `excerpt`. Any other file sends `filename`, `mimeType`, and `dataUrl`. One file. `level` is the selected power level. The server chooses a chat model for an excerpt, or a `fileGeneration` model for a file, at that level or below. It does not choose a stronger level. No such model is `200` with `{ "fileLabel": "" }` and does not change the streak.

Egress writes the same one-sentence label. The web server clips it to 240 characters and returns `{ "fileLabel": "…" }`. It does not log the excerpt, the file, or the sentence. A provider failure returns `{ "fileLabel": "" }` and does not change the streak. A call that reaches the provider writes one usage row as defined in [data-model.md](../data-model.md).

## Personal and school choice

The browser, or `POST /api/org/chat/choose` for a school key, sends the teacher's latest words and the candidate list:

```json
{
  "provider": "openai",
  "level": "medium",
  "prompt": "Grade this paper.",
  "files": [
    { "id": "part-1", "filename": "markscheme.pdf", "label": "Mark scheme for a biology paper, with points per question." },
    { "id": "part-2", "filename": "paper-1.pdf", "label": "One student's exam script." }
  ]
}
```

`files` has no data URLs. The instructions are the choice rules in [research.md](../research.md). The model is a chat model at `level` or below. The response is `{ "ids": ["part-1"] }`. Unknown ids are dropped. The page keeps ids only while the total, including the latest message's files, is at most five.

No suitable model, or a provider error, returns no ids. The page then sends the latest files only and does not change the streak. A school call that reaches the provider writes one usage row with no prompt and no labels.

## The read that follows

The existing personal file read and the existing school file read receive the chosen files only. Their prompt includes the line that earlier written results belong to earlier work and are not this student's answers or score unless the teacher asked to compare them. It does not name the files that were left out. Their error sentences, power question, and streak behavior stay as they are today.

A picture turn does not call the label route or the choice route.
