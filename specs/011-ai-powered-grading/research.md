# Research: AI Powered Grading

## The text workflow runner does not run this tool

- **Decision**: AI Powered Grading is a packaged classroom tool with its own page. It is not a `ToolWorkflow` and it does not call `POST /api/org/tools/run`.
- **Rationale**: That runner takes short text answers and returns one visible string. Its school route rejects a body that contains `schema`, `prompt`, or `instructions`, and it has no place for two PDFs or a locked sheet. This tool reads a mark scheme once, then makes one fresh provider call per pass with the same two PDFs and the same blank sheet.
- **Alternatives considered**: Adding the tool as a one-step workflow. That cannot keep a blank sheet between calls, cannot repeat a call N times without folding the passes together, and cannot check that a reply is the same sheet. Reusing the report-card form with two file fields was rejected for the same reason.

## The model receives the PDF bytes

- **Decision**: A reading and each marking pass upload the PDF bytes into a code-interpreter container and tell the model to use those bytes. The reading uploads the mark scheme only. A pass uploads the mark scheme and the student work under the fixed container names `mark-scheme.pdf` and `student-work.pdf`. The page still shows the teacher's own file names.
- **Rationale**: The spec requires the full PDF, not a text extract. `readPdfPages` drops handwriting, layout, and scans. The product already reads a teacher's PDF by uploading those bytes and asking a model with the file capability. Grading uses that same capability (`fileGeneration`), the same size cap (a data URL no longer than 8 million characters, about 5.5 MB), and the same rule that a Grok key cannot read the file.
- **Alternatives considered**: Extracting text with pdf.js and sending that text to a chat completion. That misses scanned scripts and is not the full PDF. Sending the PDFs as chat images of every page was rejected because the file path already exists and a long script would become dozens of images.

## The reply is kept only when it is the sheet

- **Decision**: The provider is not put into strict JSON mode. The hidden instruction asks for the sheet as JSON and asks the model not to wrap it in a markdown code block. It does not lock the first and last character, and it does not ask for the model's private reasoning. The page keeps a reply only when `grading-sheet` accepts it. A fence, a sentence before or after the object, an extra field, a changed label, a changed maximum, a reordered question, a missing part, a mark outside 0 through the maximum, or a blank justification is not kept. Ends of the reply may be trimmed. Internal spaces are not collapsed and the reply is not truncated into something shorter that might still parse.
- **Rationale**: The sheet is recursive, and strict structured output rejects a recursive schema. A low power level is not assumed to support that mode. The spec's check is stronger than "valid JSON": the reply must be the locked sheet filled in. The existing `/read` path cannot be reused because it collapses whitespace and cuts the reply at 12,000 characters, which would damage justifications and can cut a sheet in half.
- **Alternatives considered**: Strict `json_schema` on the Responses call. It fights the recursive shape and still would not notice a model that renamed a question inside an otherwise valid object. Repairing almost-JSON was rejected because a pass that is not the sheet must not be shown as marks.

## One school call per pass, and the personal key stays in the browser

- **Decision**: With a personal key, the browser uploads the PDFs to the provider and does not send them, the sheet, or the marks to Teatime. It posts token counts only to the existing usage route. With a school key, the browser calls `POST /api/org/tools/grade` once to read the mark scheme and once per pass. The route loads the official wording, checks that a marking sheet is still blank, asks egress `/grade` to make that one call, and returns the reply text. Egress holds the school key. The route does not write the PDFs or the reply into a table.
- **Rationale**: Separate calls are what lets the page show "Marking pass 2 of 3" and stop before the next pass. A single school submission that looped inside the server could not be stopped cleanly and would hide which pass was underway. The blank-sheet check stops a client from seeding the next call with an earlier pass's marks.
- **Alternatives considered**: One school request that runs all N passes. That breaks stop and the progress line. Letting the browser send the hidden wording was rejected because a school run must use the copy on the server.

## A failed reply is not a key failure

- **Decision**: A provider or transport failure on a school call moves that school's failure streak by one and returns a plain sentence. A reply that arrives and then fails the sheet check does not move the streak. The page says "That pass could not be used." and continues with the next pass. Stopping does not move the streak. A 400 or a 409 does not move it.
- **Rationale**: The key did its job when a reply came back. The spec treats an unusable reply as a skipped pass, not as the end of the run. This matches the existing split between a refused body and a failed provider call.
- **Alternatives considered**: Counting every unkept pass as a school failure. That would punish a readable but badly shaped reply the same way as a dead key, and N such passes would move the streak N times for one script.

## The visit lives on the device, including a refresh

- **Decision**: The mark scheme, the blank sheet, the student PDF, the pass count, the kept passes, and the teacher's choices are one IndexedDB record keyed by the signed-in user. A sessionStorage marker records that this tab still has the visit. Refresh keeps both, so the page restores them and does not start a half-finished run on its own. Navigating away deletes both. The sign-out control deletes both before it submits. A stored user id that is not the signed-in teacher is deleted on load. Tab close drops the session marker; the next load deletes the orphaned record.
- **Rationale**: Two exam PDFs at the existing size cap do not fit in sessionStorage. IndexedDB can hold them and is still on the device. Deleting in a React cleanup would also run on refresh and would break the spec. The marker distinguishes a refresh from leaving. Nothing is written to Postgres, chat, or a usage row.
- **Alternatives considered**: sessionStorage alone. It is too small for two PDFs. localStorage was rejected because it survives a closed tab more quietly and is the wrong lifetime. Keeping the visit in React state only was rejected because a refresh would drop the locked sheet and force another reading.

## The Word document is built on the device

- **Decision**: After every question and part has a selected mark, the page builds a real `.docx` from those marks and justifications and downloads it. No provider call is made. No new package is added. The file is an Office Open XML package. It is not stored on the server and it is not attached to a chat.
- **Rationale**: The marks are already chosen. Another model call could change them and, on a school key, would send the marks to Teatime only to wrap them in a file. The constitution asks for a real file rather than chat text renamed as a document. The page already has the selected tree.
- **Alternatives considered**: Asking the model to create the document through the existing file tool. That spends another call, can drift from the selected marks, and sends the selection off the device for a personal key. Adding a document library was rejected because a minimal package is enough and the repo has no document dependency today.

## Power level, allowance, and the closed page

- **Decision**: Reading and marking ask for the file capability. `chooseModel` may step down quietly. If nothing at or below the teacher's level can read a file, the page asks the existing attached-file question and does not change the saved level unless the teacher agrees. A Grok key is told "Pictures and files need an OpenAI key." and the key is not switched. If the tool is absent from `visibleClassroomTools`, the page shows "Your school has not connected this tool to your account." and does not run. If the school has not connected it but the teacher has a personal key, the page follows the report card: personal key only, and the school route still returns 403.
- **Rationale**: Those are the rules the file and tool pages already use. A new sentence or a harder block for personal keys would split this tool from the others.
- **Alternatives considered**: Blocking a personal key whenever the school has not granted the tool. The spec's closed case is the teacher who cannot open the tool. The report card already lets a personal key through, and this plan keeps that.

## Caps that keep one sheet markable

- **Decision**: A blank sheet and a filled pass share one checker. At most 200 questions and parts, nested at most 8 deep. A label is 1 to 200 characters. A maximum is a finite number greater than 0 and at most 1000. A kept mark is a finite number from 0 through that maximum, including halves. A kept justification is 1 to 2000 characters after trimming. A reply longer than 100,000 characters is not kept. Two numbers match when their numeric values are equal, so 7 and 7.0 are the same and justifications are not compared.
- **Rationale**: The spec allows a nested paper and half marks, and it requires an empty reading to be refused. The caps stop a runaway reply from becoming the locked sheet. They are large enough for a full exam script.
- **Alternatives considered**: Unlimited nesting and unlimited justification length. A single bad reply could then lock the visit or freeze the review. Requiring a parent mark to equal the sum of its parts was rejected because the spec keeps a pass that fails that sum, and the total already counts only the items with no further parts.
