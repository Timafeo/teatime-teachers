# Contract: School Chat Pictures and Files

The teacher page never sends a key. Egress is the only process that opens the school key. Model ids may be returned to the browser. Picture and file bytes may be returned. The key may not.

All web routes require a signed-in teacher whose active school choice can be `openai:school`. They reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`.

## Model ids

`POST /api/org/models`

Request: `{ "provider": "openai" }`

Response `200`: `{ "ids": ["gpt-4.1", "..."] }`

The ids are the school's OpenAI models. No key is included. A failure to list them increments the streak and returns `502` with "The organizational key could not complete that request."

## Decide the parts

`POST /api/org/chat/decide`

Request: `{ "provider": "openai", "prompt": "...", "brief": "..." }`

`prompt` is the teacher's message. `brief` is the same short text context personal chat already gives the orchestrator. Each is at most 12,000 characters.

Response `200`: `{ "parts": [{ "kind": "reply" | "picture" | "file", "instruction": "..." }] }`

The parts follow the existing orchestrator rules, including the written-reply fallback. The decision is not stored. This call does not change the streak. Provider `grok` is rejected with `400` and does not change the streak.

## Written part

The existing `POST /api/org/complete` stream stays the written part. It no longer refuses a prompt because the words picture or file appear. The chat page sends only the written part's instruction, not the whole mixed message.

A text-only school send keeps today's streak behavior on this route: provider failure increments, and a stream that shows text resets. A mixed send passes `countStreak: false` on this route and on the picture and file routes. Those calls do not touch the streak.

## Streak for one send

`POST /api/org/chat/streak`

Request: `{ "failed": true }`

Used only after a mixed school OpenAI send. `failed: true` increments the streak by one. `failed: false` sets it to 0. The body carries no prompt, picture, or file. A teacher who cannot use the school key receives `400` and the streak is unchanged.

## Picture

`POST /api/org/chat/image`

Request: `{ "provider": "openai", "level": "medium", "instruction": "...", "context": "..." }`

The server chooses an image model at `level` or the strongest weaker level that can make a picture. It does not choose a stronger level.

Response `200`: `{ "model": "gpt-image-1", "dataUrl": "data:image/png;base64,..." }`

The picture is one PNG, 1024 pixels square. `400` when the level cannot make a picture: "That request is not available at the selected power level." That refusal does not change the streak. `502` when the provider fails: "The picture could not be made." That failure is reported to the page so the send can increment the streak once. The error body has no key.

## File

`POST /api/org/chat/file`

Request: `{ "provider": "openai", "level": "medium", "instruction": "...", "context": "...", "files": [{ "filename": "notes.docx", "mimeType": "...", "dataUrl": "..." }] }`

`files` is optional and only carries files already in the conversation that the new file needs, matching the personal chat. The server chooses a file model at `level` or below. It does not choose a stronger level.

Response `200`: `{ "model": "gpt-4.1", "note": "Created the warm-up.", "files": [{ "filename": "warm-up.docx", "mimeType": "...", "dataUrl": "..." }] }`

At most two files. A document is a real `.docx`, a spreadsheet a real `.xlsx`, and slides a real `.pptx`. `400` uses the same power-level sentence as a picture and does not change the streak. `502` says "The file could not be made." A result over the existing chat size limit is the same failure.

## Egress

The web server calls egress with the sealed ciphertext and nonce. Egress opens the key in memory and does not write it.

- `POST /image` with the chosen model and prompt. Returns the data URL and model.
- `POST /file` with the chosen model, instructions, prompt, and any attached files. Returns the note, model, and files.

Both require the existing egress auth header. A provider error is `502` with `{ "ok": false }` and no key. Egress does not update the streak and does not write usage.

## Usage

After a visible part reaches the provider, the web server writes one `usage_events` row as defined in [data-model.md](../data-model.md). The decide call and the chat namer do not.

## Page

School OpenAI chat uses these routes and the existing consent question. School Grok, asked for a picture or a file, shows "Pictures and files need an OpenAI key." and does not call these routes. Personal OpenAI chat does not call them.
