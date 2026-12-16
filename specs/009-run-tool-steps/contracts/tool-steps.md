# Contract: Tool Steps

The page already holds the step list for a personal run and does not call these routes between steps. These routes are the school run, plus the personal usage note that carries counts only.

Secrets rejected on every body: `apiKey`, `password`, `vaultSecret`, `schoolKey`. Replacement wording rejected on a run body: `prompt`, `messages`, `instructions`, `steps`. A rejected body returns 400 with a plain error and does not change the school failure streak.

## POST `/api/org/tools/run`

Runs one packaged tool on the school key.

**Request**

```json
{
  "toolId": "report-card",
  "provider": "openai",
  "level": "medium",
  "answers": {
    "studentName": "Avery",
    "positives": "Leads the group work.",
    "improvements": "Check the units.",
    "curriculum": "Forces and motion",
    "length": "standard"
  }
}
```

`toolId` is one of `report-card`, `eal-adjuster`, `assessment-generator`, `content-generator`. `provider` is a school provider the account can use. `level` is `extreme`, `high`, `medium`, or `low`. `answers` matches [data-model.md](../data-model.md).

**Responses**

| Status | When | Body |
| --- | --- | --- |
| 200 | The path runs and the visible step streams | `text/event-stream`. Before each provider call the stream sends a `step` event `{ "id": "relate", "state": "started" }`. After a private step finishes it sends `{ "id": "relate", "state": "finished" }`. The visible step then uses the same token stream `/api/org/complete` already returns. A `step` event carries the step id and the state only. |
| 409 | Nothing at the chosen level or below can write, and a stronger level can | `{ "increase": true, "level": "high" }` before any provider call |
| 400 | Missing answer, unknown tool, bad level, replacement wording, or a secret field | `{ "error": "The result could not be written." }` |
| 403 | The school has not allowed this tool for the teacher | `{ "error": "Your school has not connected this tool to your account." }` |
| 502 | A provider call failed or the visible step was empty | `{ "error": "The organizational key could not complete that request." }` |

A 409 does not change the streak. The device may submit the same answers again with the agreed level. That second submission is the run.

The route writes one usage row per provider call it made. It does not write the answers, the notices, or the replies. A skipped step sends no `step` event and writes no usage row.

## POST `/api/tools/mine/run`

Runs one custom tool on the school key. The saved instruction is loaded by `toolId`. The client message list is no longer accepted.

**Request**

```json
{
  "toolId": "184e6fd8-a694-4b5a-bbae-233b00b0d4be",
  "provider": "openai",
  "level": "medium",
  "answers": {
    "field-id": "recursion"
  }
}
```

**Responses**

Same status codes as the packaged route. A tool the teacher cannot open returns 403. An unknown field, or a required field left empty, returns 400. The visible stream is the single saved step.

## Personal usage note

After a personal run, the device may post one row per provider call it made.

- A custom tool keeps `POST /api/tools/mine/{toolId}/usage`.
- A packaged tool uses `POST /api/org/tools/usage`.

**Request**

```json
{
  "toolId": "report-card",
  "provider": "openai",
  "model": "gpt-4.1-mini",
  "connectionId": "5d9742bc-1b9f-41c5-897d-51bd22a186f0",
  "inputTokens": 120,
  "outputTokens": 80,
  "status": "completed"
}
```

The route rejects secret fields and rejects `prompt`, `messages`, `instructions`, `answers`, and `output`. `organizationId` in the body is ignored. The row is stored for the signed-in user and their own connection. A failed personal step may be posted as `"status": "failed"`. This note does not change the school failure streak.

## Personal run

No request to Teatime is required to perform the steps. The device builds each step from the shared list and the answers, calls the provider, holds a private reply in page memory, and streams the visible step into the result already on the page. It updates the notice trail from that same list. The hidden wording is not placed in the document as text the teacher can read. The routing line `choice: course` or `choice: notes` is removed before the reply is shown or passed on.
