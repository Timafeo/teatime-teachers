# Contract: Organizational written run

## Web route

`POST /api/org/complete`

Signed-in account only. Body:

```json
{ "toolId": "chat", "level": "medium", "prompt": "the written request" }
```

`toolId` is `chat` or `report-card`. `level` is `extreme`, `high`, `medium`, or `low`. `prompt` is required text, trimmed, 1 to 12000 characters.

The body must not contain `apiKey`, `password`, `vaultSecret`, or `schoolKey`.

The route rejects the run in plain language when the effective key choice is personal, when organizational mode is unavailable, or when the prompt is empty.

The route does not write the prompt into an audit row or a usage row.

On a provider failure it increments `org_key_fail_streak` and returns a plain error. On success it sets the streak to 0 and returns:

```json
{ "text": "the reply", "model": "the model id" }
```

A chat request whose prompt asks for a picture or a file is refused before egress is called, with the sentence "Pictures and files need your personal key for now." That refusal does not change the streak.

## Egress

`POST /seal` and `POST /complete` require header `x-egress-auth`.

`/seal` body is `{ "key": "..." }`. Response is `{ "ciphertext": "...", "nonce": "..." }`. The raw key is not logged.

`/complete` body is `{ "ciphertext": "...", "nonce": "...", "level": "medium", "prompt": "..." }`. Egress decrypts, lists models, picks a text model at that level or the strongest weaker level that can write, and returns `{ "text": "...", "model": "..." }`. It does not choose a stronger level. If nothing at that level or below can write, it fails without calling a stronger model. The caller then shows the existing consent path only on personal runs. On an organizational run the teacher sees: "That request is not available at the selected power level." The streak increments only when the provider itself fails, not when the level cannot write.

Egress does not store the prompt.
