# Research: Run Tool Steps

## Where the step list lives

**Decision**: One module in the web app, `apps/web/src/lib/tool-steps.ts`, holds the packaged step lists. The tool page imports it, so the personal runner has the steps as soon as the page is open. The school route imports the same module. A custom tool is not in that module. Its single step is built from the saved instruction and the saved field labels, which the page already loaded and which the school route reads again from the database.

**Rationale**: The personal key has to call the provider from the device, so the device must already have the wording. Sharing one module keeps the school copy the same list without the device sending it. Putting the list in a package egress imports would pull tool wording into the only process that holds the school key, and egress does not need it.

**Alternatives considered**: Sending the step list from the device to the school route. Rejected, because a changed page could then spend the school key on other wording. The current `/api/org/complete` and `/api/tools/mine/run` routes already accept that wording, which is the gap this feature closes for tools. Copying the list by hand into a second server file. Rejected, because the two copies would drift.

## Who loops

**Decision**: The browser loops a personal run. The web server loops a school run, and each step is one existing egress completion. Egress is not taught about steps.

**Rationale**: Between personal steps the device must not contact Teatime. Between school steps the key is already on egress, and the browser has nothing to add. Teaching egress about tools would mix tool rules into the key holder.

**Alternatives considered**: The browser loops a school run by posting each step. Rejected. That is the old bounce, and it would also hand the school route a client-written prompt. One egress call that receives the whole list. Rejected for this feature. The web server can hold the private reply between two calls it already knows how to make.

## What a school submission contains

**Decision**: `{ toolId, provider, level, answers }` for a packaged tool. `{ toolId, provider, level, answers }` for a custom tool, where `toolId` is the saved tool's id. `answers` is a string map of the field ids the tool already shows. The route rejects a body that contains `prompt`, `messages`, `instructions`, `steps`, `apiKey`, `password`, `vaultSecret`, or `schoolKey`.

**Rationale**: The server can rebuild every step from the tool id and the answers. Anything else is replacement wording or a secret.

**Alternatives considered**: Keep posting a finished prompt and only add the step runner for the report card. Rejected. The one-step tools would still let a changed page write the school prompt.

## Report card path

**Decision**: The report card has three steps, and one submission runs one or two of them. If `curriculum` is empty, the run goes straight to `comment-notes`, which writes the family comment from the notes alone. If `curriculum` is present, `relate` runs first. That step is private. It relates the notes to the course and must finish with one of two choices: `course` or `notes`. `course` runs `comment-course`, which writes the family comment from the private reply and the original notes. `notes` runs `comment-notes`. The other comment step does not run. Both comment steps are visible, use the length the teacher chose, and do not invent grades, awards, or behaviour. EAL Adjuster, Assessment Generator, and Content Generator move their current hidden wording into one visible step each. The questions on those forms do not change.

**Rationale**: The spec asks the runner to funnel a reply into a later step, to choose from the teacher's answers, and to choose from a reply. The report card is the real tool that does all three. An empty course field should not spend a call pretending to relate the notes to a course.

**Alternatives considered**: Keeping the report card as a fixed two-step list and proving branches only with a fixture tool. Rejected. The constitution does not want invented tools, and an empty course field is a real choice the teacher already makes. Showing the private step behind a disclosure. Rejected. The teacher reads the family comment. The notice says what is happening.

## How the next step is chosen

**Decision**: A step has one of three continuations. `next` names one step id. `when` names a step from the answers before any provider call, which is how an empty course field skips `relate`. `choice` names a closed map from a token in the reply to a step id, which is how `relate` picks a comment step. The token is the last line of that reply, `choice: course` or `choice: notes`. That line is removed before the reply is passed on, and it is never shown. A choice outside the map, a missing choice, a step id outside the tool, or a step that already ran stops the run with one plain message. A path stops after eight provider calls.

**Rationale**: A closed set keeps a reply from inventing a new prompt. Cutting the choice line keeps the routing note out of the family comment and out of the next prompt. The eight-call stop is a backstop against a list that points at itself.

**Alternatives considered**: Letting the model return a free next prompt. Rejected. That is the old workflow language, and the school key would then be spending calls the tool author did not write. A general expression language for answer rules. Rejected. The empty-course rule is one field check. More rules can be added when a tool needs them.

## Notices

**Decision**: A progress node is its own line. The report card shows "Checking the notes against the course" before that writing step, "Skipping the course check (none provided)." when the course field is empty, "Writing the family comment" before the comment, and "Completed!" when the comment has arrived. The one-step tools use "Rewriting the text", "Writing the questions", "Writing the class text", and "Writing the result", then "Completed!". The page shows the lines already reached and the line underway. A skip line is shown, and that writing step is not marked finished. A failed step is not marked finished. The trail may stay above the result. It never includes hidden wording or a private reply. On a personal run the page updates the trail itself. On a school run the stream sends `progress` events with the notice id and `started` or `finished`, and the page looks up the words in its own copy. The visible step then streams as it does today. The event does not carry the reply.

**Rationale**: The teacher asked to see what finished and what is happening next while the following step is still going. The notice belongs to the step list, so both runners show the same words. Sending the id rather than the sentence keeps the school stream from becoming a second copy of the wording.

**Alternatives considered**: One shared "Writing…" line for every tool. Rejected. It cannot tell the teacher that the course check finished and the comment is now being written. Sending the notice text from the server. Rejected. The page already has the step list, and a server-supplied sentence would let a modified response put arbitrary text in the trail.

## Order, streaming, and failure

**Decision**: Private steps are read to completion before the next step starts. The chosen visible step is the one that streams. If any step fails, the runner stops, the private text is dropped, the failed notice is not marked finished, and the teacher sees one plain message. A school failure streak moves by one for that submission when a provider call was attempted and the visible result did not arrive. It moves to zero when the visible result arrives. A 400 refusal, a missing answer, a blocked tool, a skipped step, or a declined stronger level does not move it.

**Rationale**: The page already streams one result. The trail covers the wait before that result. Counting every failed step would punish a two-step tool twice for one submission.

**Alternatives considered**: Streaming the private step into a hidden buffer on the page for a school run. Rejected. The private reply would then sit in the browser for a school run even though the server can keep it.

## Power level

**Decision**: The teacher picks one level for the run. A writing step may name a ceiling. The call uses the quieter of the teacher's level and that ceiling, then steps down quietly if that band has no model that can write. If nothing at or below the teacher's level can write, the existing increase question is returned before any provider call. Accepting raises the level for the whole path, still limited by a step ceiling when that ceiling is quieter. Declining runs nothing. A step cannot name a level above the teacher. The old file's `medium_low` is this kind of ceiling, not a replacement for the teacher's choice.

**Rationale**: The spec asks for one decision for the whole run. Asking on step two would bill step one and then stop, or would show a question in the middle of "Writing…".

**Alternatives considered**: Letting each step replace the teacher's level. Rejected. The teacher chose the ceiling for the run. A step may only pull that call downward.

## Usage

**Decision**: One existing usage row per provider call that was actually made. Columns stay `toolId`, `provider`, `model`, token counts when the provider returned them, and `status`. No new column. The row does not contain step wording, answers, private replies, or the visible result. The school runner writes these rows itself. The personal runner posts the same counts after the run to the existing custom-tool usage path for a custom tool, and to a small packaged-tool usage path that rejects secret fields and rejects any prompt or reply text. A personal post cannot record a school organization on behalf of a call the server did not make.

**Rationale**: The number of rows is the number of writing steps. The server is the authority for school charges. The personal key's bill is already on the teacher's account, and the server never saw those calls.

**Alternatives considered**: One row with a step count column. Rejected. It needs a migration for a number the row count already gives. Skipping personal usage. Rejected. The spec asks for the steps to be recorded, and the constitution already asks usage to name the tool and the provider without storing the prompt.

## Chat

**Decision**: `/api/org/complete` stays as it is for chat. Classroom tools and custom tools stop calling it with a client-built prompt.

**Rationale**: A chat message is the teacher's wording. A tool step is not.

**Alternatives considered**: Moving chat onto the step runner. Rejected. Chat is out of scope, and a chat has no official step list to rebuild.
