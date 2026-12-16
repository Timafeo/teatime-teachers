# Research: Upload Teacher Files

## How a reply uses an attached file

- **Decision**: Send the teacher's files to the provider's code interpreter and ask for a written reply. This is the same container upload the product already uses when the assistant makes a file. The call returns text only. It must not turn that text into a document, and it must not require the model to create a file.
- **Rationale**: The chat already stores file bytes, but the written reply only peeks at a short excerpt of a Word document or a plain-text file. A PDF, a spreadsheet, a slide deck, and a picture are not read that way. The code interpreter already accepts those bytes. One call can see every file on the send, up to five.
- **Alternatives considered**: Keep the short excerpt. It cannot meet the requirement that the reply use a detail from a PDF or a spreadsheet. Extract each kind of file in the browser with a separate parser. That is a homemade reader, and it would diverge between the browser and egress. Send pictures through vision and documents through the container. A send that mixes both would need two calls and two capabilities. The container already accepts a picture.

## Which capability the power level must have

- **Decision**: Any attached file, including a PNG or JPEG, needs `fileGeneration`. `chooseModel` may step down to a weaker file-capable model and must not announce that. If none at the selected level or below can read files, ask before using a stronger level. Yes saves the weakest level that has `fileGeneration` and then runs the whole send. No leaves the saved level unchanged, leaves the files attached, and sends nothing.
- **Rationale**: `fileGeneration` is the capability already mapped to models that can use the code interpreter. A picture is one of the five files, so it uses that same capability. The question must not say "image generation" or "file generation", because the teacher is not asking for a new picture or a new document. The sentence names using an attached file.
- **Alternatives considered**: Treat a picture as `multimodalInput` and a document as `fileGeneration`. That splits one attach action into two power checks. Hide the attach control unless the selected level itself can read files. That is the live-voice exception, and the constitution does not extend it to files.

## Personal key and school key

- **Decision**: A personal OpenAI key reads the files from the browser. A school OpenAI key reads them through egress. The browser sends the file bytes and the sealed school key material the web server already holds. It does not send the school key, and it does not receive it. Grok, personal or school, is refused before the call with "Pictures and files need an OpenAI key." The selected key does not change. That refusal does not change the school failure streak.
- **Rationale**: Principle II and principle III already split the two paths. The product already refuses pictures and files on a non-OpenAI key with that sentence.
- **Alternatives considered**: Upload every file to Teatime and let the server call with a personal key. That would put the personal key on the server. Switch to the school key when the personal key cannot read the file. The spec forbids switching keys.

## What is kept

- **Decision**: Chat stores the teacher's files as parts of the user message, the same way it stores a generated file. Opening the chat later shows the name and the existing download. A report card run and a custom-tool run keep the files in page state. Leaving the page drops them. They are not written into a chat. The written result stays unsaved, as it does today. A usage row records who, which tool, which provider, and the model. It does not record the file, the teacher's words, or the reply.
- **Rationale**: Chats are stored. Student work on a tool is not, unless the teacher saves the result. The existing usage rows already omit prompt and output.
- **Alternatives considered**: Store tool files so a refresh can rerun them. That would keep student work the teacher did not save. Skip storing chat files and only keep the name. The teacher must be able to open the file again.

## How many files a later reply rereads

- **Decision**: The read call uploads at most the five most recent files the teacher attached in that conversation. A tool run uploads only the files attached on that visit. Assistant-made files stay on the existing generation path, which still returns at most two files. Their bytes are not added to the teacher's five.
- **Rationale**: Five is the send limit the teacher asked for. A long chat can contain more than five stored files. The latest five are the ones a follow-up can still use. Older files remain stored and can still be opened by the teacher.
- **Alternatives considered**: Reread every stored file on every later reply. One chat could grow without a bound. Keep the old carry of two documents and three pictures. A send of five files would silently drop three of them.

## The orchestrator and spoken mode

- **Decision**: Attached files are context. The orchestrator is told the names only, and that those names are not a request to create a picture or a file unless the teacher's words ask for one. An empty composer can still be sent when at least one file is attached. Spoken mode does not attach a file and does not upload a pending file. A file already attached is included only when the teacher sends a typed message.
- **Rationale**: The orchestrator decides reply, picture, and file from the teacher's words. A worksheet attached to "quiz me on this" must stay a written reply. Voice is a separate session and is out of this feature.
- **Alternatives considered**: Skip the orchestrator whenever a file is attached and always write a reply. The teacher can still ask for a picture in the same send. Feed pending files into the live voice session. The spec says spoken mode does not attach a file.

## One control, and the checks before send

- **Decision**: Chat, the report card page, and a saved custom tool render one attach control. The checks live in one module. A file is refused before send, the text already on the page stays, and the teacher can send without the refused file. The sentences are: "That kind of file cannot be attached.", "That file is too large to keep.", "That file is empty.", and "You can attach up to five files." Accepted kinds are `.docx`, `.xlsx`, `.pptx`, `.pdf`, `.txt`, `.png`, `.jpg`, and `.jpeg`. Two files whose stored names would match get a visible `-2` before the extension, then `-3`, and so on. The tool designer, the try page, and a school tool with no form are unchanged.
- **Rationale**: The spec requires the same attach action in the three places, a plain refusal, and names the teacher can tell apart. The size check is the one a chat message already enforces.
- **Alternatives considered**: A different picker on each page. Three copies of the kind and size rules would drift. Accept older `.doc`, `.xls`, and `.ppt` files. Those are outside the kinds the spec names.

## A user message can hold the files

- **Decision**: A saved user message may contain up to six parts: an optional text part plus up to five file parts. A picture the teacher attached is an image part with a filename. Any other accepted file is a text part whose text is the data URL and whose filename is set. The assistant's generated file is still at most a short note plus two files.
- **Rationale**: The message check currently stops at three parts, which is enough for a generated note plus two files and not enough for five teacher files. The download the chat already renders needs the filename and the data URL.
- **Alternatives considered**: Store the five files in a new table. The message part already holds a generated file, and a new table would be a second copy of the same idea.
