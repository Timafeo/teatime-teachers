# Contract: Picture turns on the Responses API

The teacher page never sends a key. A personal OpenAI key calls the provider from the browser. A school key is opened only by egress. Picture bytes may be sent to the provider and may be returned. The key may not. The response id may be saved. It is not a key.

All school web routes require a signed-in teacher whose active school choice can be `openai:school`. They reject a body that contains `apiKey`, `password`, `vaultSecret`, or `schoolKey`. A Grok provider is rejected with `400` and "Pictures and files need an OpenAI key." before the streak changes.

## When the page calls

The page does not sort the words into edit, create, and look.

| Situation | Call | Teacher-facing result |
| --- | --- | --- |
| A picture is in the chat, a picture is attached, a usable response id exists, or the orchestrator says this turn is a picture. The key is OpenAI. | The Responses picture call below | Whatever the model returns: a written answer, a picture, or both. A failure uses the sentence in Failure. |
| The words refer to a picture and the chat has none | None | "There is no picture to use." |
| No picture is involved | Today's written chat call | Today's written reply |
| The selected key is not OpenAI | None | "Pictures and files need an OpenAI key." |

A document on the send still uses today's file read. A picture-only question does not.

The missing-picture stop, the Grok refusal, and a power-level refusal do not change the school failure count.

## Personal picture turn

The browser sends `POST https://api.openai.com/v1/responses` with the personal key in the Authorization header.

The JSON contains:

- `model`: the chat model at the selected power level or below. When image inputs are included, the model has `multimodalInput`.
- `instructions`: the four sentences in [research.md](../research.md). A question is a written answer. A picture with no other words is described. A new subject that does not refer to an existing picture is a new picture. A picture attached on this message is the picture meant by "this picture."
- `input`: the teacher's words. When this send attaches pictures, those PNG or JPEG data URLs are image inputs, one to five, and they are not clipped to the text limit. Older pictures are included only when there is no usable response id, as in [data-model.md](../data-model.md).
- `previous_response_id`: the stored id when its owner is `personal`. Omitted otherwise.
- `tools`: one image tool, `action` left as `auto`, `model` the preferred `gpt-image` id at the selected level or below. `partial_images` may be `2`.
- `tool_choice` is omitted.

The final picture, when there is one, is saved as one assistant image part. Written text, when there is some, is saved as one text part. Partial pictures are shown and then discarded. The response id and the owner `personal` are saved on the conversation. The save does not include the key.

A provider error, a picture that is not a PNG or JPEG data URL, or a data URL longer than 8 million characters does not call `POST /v1/images/generations` or `POST /v1/images/edits`. If the provider rejects `previous_response_id`, the browser retries once without it and with the stored picture bytes.

## School picture turn

`POST /api/org/chat/respond`

Request:

```json
{
  "provider": "openai",
  "level": "medium",
  "conversationId": "…",
  "prompt": "use the same art style and outfits, but create a guest wearing those robes",
  "previousResponseId": "resp_…",
  "images": [{ "mimeType": "image/png", "dataUrl": "data:image/png;base64,..." }]
}
```

`images` is omitted when a usable school response id is sent. Otherwise it follows the same one-to-five rule as the personal call. `previousResponseId` is sent only when the stored owner is `school`. `prompt` is the teacher's words, at most 12,000 characters. No transcript and no `Picture:` label is added.

The server chooses the chat model and the `gpt-image` tool model at `level` or below. It does not choose a stronger level. When the turn needs the image tool and no such model exists, the response is `400` with "That request is not available at the selected power level." and the streak does not change.

The web server calls egress `POST /respond` with the sealed ciphertext, the nonce, the two models, the prompt, the optional images, and the optional response id. Egress opens the key in memory, calls `POST /v1/responses`, and streams text, up to two partial pictures, the final picture, the model names, and the new response id. It does not log the key or the picture bytes.

The page saves the final picture and any written answer the same way as the personal call, and saves the new response id with owner `school`.

`502` uses the failure sentence below when the provider fails or the picture is too large to keep. The error body has no key. The server does not retry on the text-only picture call. A rejected response id is retried once without it, with the stored picture bytes, still inside this route.

## Failure

When the teacher asked to recreate or change a picture, the sentence is "The picture could not be changed." When the teacher asked a question about a picture, the sentence is the existing written-reply failure. Neither case makes a substitute picture.

## Power level

The page asks with the question already used before a stronger level makes a picture when this turn needs the image tool and the selected level has no `gpt-image` model at that level or below. A written question that can be answered by a model that sees pictures does not ask that question only because the level has no image tool. No leaves the saved level unchanged and performs no call. Yes saves the weakest level that has the image tool, then runs that one request.

## Usage

A school call that reaches the provider writes one `usage_events` row as defined in [data-model.md](../data-model.md). The row has no picture, no prompt, no reply, and no response id. A personal call writes no school usage row.
