# Research: School Chat Pictures and Files

## Decision: The school OpenAI chat uses the same part split as a personal chat

A school OpenAI send is read by the existing orchestrator. The decision is reply, picture, file, or a combination. Each part then runs at the chat tool's saved power level with the capability that part needs. An unclear decision becomes a written reply. A broken decision is tried up to three times and then becomes a written reply. A broken decision never becomes a picture or a file.

**Rationale**: The spec says a school OpenAI chat works the same way as a personal OpenAI chat. That chat already decides the parts before any picture or file is made.

**Alternatives considered**: Keep the current school shortcut that treats the whole message as one written run, and only special-case messages that contain picture or file words. That drops mixed messages and can misread a written request that mentions a picture. A second, simpler classifier was rejected for the same reason.

## Decision: The orchestrator runs through egress, not in the browser

The browser sends the teacher's message and a short text brief. The web server asks egress to run the low written call with the existing strict decision shape. Egress opens the school key only for that call and returns the decision text. The web server parses it. The decision is not shown and not stored. The call does not change the failure streak.

**Rationale**: The school key must not reach the teacher's device. The personal orchestrator holds the teacher's own key in the browser, which a school-only teacher does not have. Switching them to a personal key would violate the spec.

**Alternatives considered**: Run the orchestrator with a personal key when one exists. Rejected, because a teacher with only the school key could not start the request, and a teacher with both keys would silently leave the key they selected.

## Decision: Pictures and files are two egress calls, not the text stream

Egress gains two operations beside the existing written stream. One asks OpenAI for one PNG and returns a data URL. The other asks OpenAI's code interpreter for a real file and returns at most two files, each as a data URL with its filename and type, plus one short note. The web server picks the model before the call. Egress does not choose a stronger level. Errors returned to the web server have any key-shaped text removed. The key is not logged and not included in the response.

The picture call matches the personal call: one image, 1024 pixels square, PNG. The file call matches the personal call: a Word document is a `.docx`, a spreadsheet an `.xlsx`, and slides a `.pptx`. Chat text is not wrapped up and named as a document. A file larger than the personal chat already accepts (about 5.5 MB, or an 8 million character data URL) is a plain failure.

**Rationale**: The written stream only carries text deltas. A picture or a file is one finished result. Reusing the personal request shape keeps the two paths the same for the teacher.

**Alternatives considered**: Stream the file bytes through the written stream. Rejected, because that stream's contract is text, and a partial file is not useful. Importing the browser client into egress was rejected because egress is a separate process and must not take on the browser vault.

## Decision: The browser still asks before a stronger level

The browser loads the school OpenAI model ids, which are not secret, and uses the same power rules as a personal chat. If the saved level cannot do a part and a weaker level can, that part uses the weaker level with no announcement and the saved level stays. If a part needs a stronger level, the existing question appears. Yes saves the weakest level that covers every blocked part and runs the whole request. No, dismiss, and Escape leave the level unchanged and skip the blocked parts. Continue-without runs only the parts that already fit.

The server checks the posted level again and picks the model itself. It does not step up on its own. If nothing at that level or below has the capability, it refuses in plain language, does not call the provider, and does not change the failure streak.

**Rationale**: Consent is a teacher-facing rule and already lives in the chat page. The server still has to refuse a request that asks for a capability the posted level cannot do, so the browser cannot skip the question by naming a stronger model.

**Alternatives considered**: Hide the question and let the server return "not available at the selected power level," which is what a school written run does today. Rejected, because the spec requires the same consent question personal chat already uses.

## Decision: The failure streak is judged once per send

Hidden calls do not change it: the orchestrator, the chat namer, a Grok refusal, and a declined power increase. After the visible parts of one send finish, one provider failure increments the streak by one, even if an earlier part of that send succeeded. The written part that succeeded stays in the conversation. A send whose visible provider calls all succeed resets the streak to 0. Three increments in a row still show "The organizational key is failing." The key is not on that screen.

**Rationale**: Counting every internal call would raise the flag because one message asked for three parts. Resetting on the successful written part and then failing the picture would wipe earlier failures. One outcome per send matches "three failures in a row."

**Alternatives considered**: Leave picture and file failures off the flag, as the old refusal did. Rejected, because those calls now spend the school key.

## Decision: No new stored shape

A school picture is saved as an image part whose content is the data URL, with the model on the message. A school file is saved like a personal file: a short note, then up to two file parts with filename and type. Reopening the conversation loads those parts. A usage row is written per visible part that reached the provider: teacher, school, chat tool, provider, model, token counts when the provider reports them, and completed or failed. The row has no request text, picture, or file. The orchestrator and the namer do not write a usage row.

**Rationale**: Personal chat already stores pictures and files this way. The usage table already exists. A new table would not change what the teacher sees.

**Alternatives considered**: Store the file outside the message. Rejected, because the personal conversation would then keep files differently from the school conversation.

## Decision: Grok and the other tools stay where they are

A school or personal Grok message that asks for a picture or a file is refused before any provider call, with "Pictures and files need an OpenAI key." The streak does not change. The product does not switch to the school OpenAI key. The written school stream no longer refuses a prompt just because it contains those words, because the chat page splits parts first and sends the written part on its own. The report-card tool and My Tools stay written-only. Personal OpenAI chat is unchanged.

**Rationale**: The spec limits pictures and files to a school OpenAI chat and leaves the other tools alone. The old school refusal sentence was a stand-in for this feature.

**Alternatives considered**: Keep the refusal inside the written school route. Rejected, because a written part that mentions a picture would be blocked after the orchestrator had already separated it.
