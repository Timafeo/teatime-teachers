# Contract: Teacher File Attachments

The attach control, the personal read, and the school read. Generated pictures and generated files keep the contract in `specs/004-school-chat-media/contracts/org-chat.md`.

## Attach control

The same control appears in the chat composer, on the report card form, and on a saved custom tool. It does not appear on the tool designer, the try page, a school tool with no form, or the spoken-mode control.

The teacher picks a file. The page checks it before send:

| Result | Sentence | What stays |
| --- | --- | --- |
| Kind not accepted | That kind of file cannot be attached. | The text already on the page, and any files already accepted. |
| Empty | That file is empty. | The same. |
| Too large to keep | That file is too large to keep. | The same. |
| Already five | You can attach up to five files. | The first five. |

Accepted kinds are a Word document (`.docx`), a spreadsheet (`.xlsx`), a slide deck (`.pptx`), a PDF (`.pdf`), plain text (`.txt`), and a PNG or JPEG picture. A picture counts as one of the five.

Each accepted file shows its name and can be removed before send. When two files would share a stored name, the later one is shown with `-2` before the extension, then `-3`, and so on. Both stay.

Send is allowed when there is typed text, or at least one accepted file, or both. On a tool page, required fields are still required. Spoken mode does not add a file and does not send the pending files.

## Personal read

The browser calls the provider with the teacher's personal OpenAI key. The key is not sent to Teatime.

The call uploads at most five files into a code interpreter container and asks for a written answer. The answer is text. The call does not save that text as a document. A chat then stores the teacher's files on the user message through the existing message save, which already rejects a body containing `apiKey`, `password`, or `vaultSecret`.

If the selected provider is not OpenAI, the page shows "Pictures and files need an OpenAI key." and does not call the provider.

## School read

`POST /api/org/chat/read`

Signed-in teacher. The body must not contain `apiKey`, `password`, `vaultSecret`, or `schoolKey`.

| Field | Rule |
| --- | --- |
| provider | `openai`. Anything else is `400` "Pictures and files need an OpenAI key." The streak does not change. |
| level | A power level. |
| toolId | `chat`, `report-card`, or the custom tool's id. It selects the usage row only. |
| prompt | The teacher's words or the tool fields. May be empty only when `files` is not empty. |
| files | 1 to 5 items. Each has a filename, a media type, and a data URL. A data URL over 8 million characters, a file over about 5.5 MB, a sixth file, or a kind the attach control would refuse is `400`. The streak does not change. |

The web server loads the sealed school key and asks egress to read. Egress opens the key only for that call.

Success is `{ "model", "text" }`. `text` is the written reply. `model` is the file-capable model at the posted level, or the strongest weaker level that can read files. The route writes one `usage_events` row when `toolId` is `chat`, with no file, prompt, or reply, and sets the streak to 0.

No file-capable model at that level or below is `400` "That request is not available at the selected power level." The streak does not change. The route does not pick a stronger model.

A provider failure, or a reply with no text, is `502` "The file could not be read." The streak increments by 1. The error body is `{ "ok": false }` in spirit: no key, no provider body, and no file bytes. Egress does not log the key or the file bytes.

Report card and a custom tool call this route instead of the written stream when files are attached. They do not call both. A custom tool still posts its existing usage row, without the file. A report card result stays on the page.

## Egress

`POST /read`

Called by the web server with the shared egress auth, the sealed key, the provider, the model, the prompt, and the files. Egress opens the key, uploads the files to a container, and asks for a written answer. It returns `{ "text" }` or a failure with key-shaped text removed. It does not return a generated file and does not choose a different model.

## Power question

Before a personal or school read, the page checks the selected level.

When a file-capable model exists at that level or below, the page uses it and does not announce a step down.

When one exists only above the selected level, the page asks: "It looks like you're asking to use an attached file, but this is not available at the selected power level. Should we increase the level?" Yes saves that stronger level and sends. No sends nothing and leaves the files and the typed text in place. There is no continue-without button. The file is context for the whole send, and the teacher can remove it.

When no level can read files, the page says so in plain language, does not offer Yes, and does not name a model.

The existing generation question is unchanged for a send that asks for a new picture or a new file and has no teacher attachment blocking the level.

## Chat save

A user message accepts up to six parts. File parts use the existing download. The assistant message still shows the quiet info control for the model that wrote the reply, not for the teacher's file.
