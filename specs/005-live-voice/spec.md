# Feature Specification: Live Voice

**Feature Branch**: `005-live-voice`

**Created**: 2026-11-17

**Status**: Draft

**Input**: User description: "On chat, a teacher can start a spoken chat and hear the reply. On a tool form, a teacher can start voice while looking at the form. The assistant listens with the page in mind, fills the empty fields from what the teacher says, and submits the form when it has enough."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Speak and hear a chat (Priority: P1)

A teacher opens a chat and starts spoken mode. That mode is one live conversation: the teacher and the assistant can speak at the same time, and talking over the assistant stops the reply because the session itself stops, not because the page merely cuts the sound. The same words appear in the conversation, so a teacher in a noisy room can read them. Spoken mode is off until the teacher starts it, and a clear control ends it. It is offered only when the power level selected for chat has a model that can hold that live session. Leaving spoken mode returns the chat to typing. The conversation keeps the words and does not keep the sound.

**Why this priority**: Spoken chat is the simple half of live voice. A teacher can use it without any tool form, and it matches the spoken chats teachers already know from other tools.

**Independent Test**: Open a chat, start spoken mode, say "Give me a one-sentence warm-up about frogs," and confirm a spoken reply is heard and the same words appear in the conversation. End spoken mode and confirm the next message can be typed. Leave and reopen the chat and confirm the words are still there and the sound is not.

**Acceptance Scenarios**:

1. **Given** a teacher is in a chat and spoken mode is off, **When** they start spoken mode and say a short request, **Then** they hear a spoken reply and see those same words in the conversation.
2. **Given** the assistant is still speaking, **When** the teacher starts talking, **Then** the spoken reply stops and the new thing they said is heard.
3. **Given** spoken mode is on, **When** the teacher ends it, **Then** the chat accepts typing again and does not keep listening.
4. **Given** a spoken exchange has finished, **When** the teacher leaves and opens the same chat again, **Then** the words are still there and the sound does not play again.
5. **Given** spoken mode is on and the teacher asks for a picture or a file, **When** the selected key can make that, **Then** the conversation still produces it the way a typed message does, and any written reply is also spoken.

---

### User Story 2 - Talk through a tool form (Priority: P1)

A teacher is looking at a form that asks for a few fields and then writes a result. They can start voice on that page only when the power level selected for that tool has a model that can hold a live spoken session. The assistant knows which tool this is, which fields are on the page, which of those are required, and which already have text. It summarizes what the teacher says into the matching empty fields, in view, while they talk. A field the teacher already filled stays as they left it unless they clearly say to change it. When the teacher finishes speaking and every required field has something they provided, the form submits itself. The teacher does not have to press the tool's button. If something required is still missing, or the assistant cannot tell which field a remark belongs in, it asks a short question, heard and shown on the page, and does not submit yet. It does not invent details the teacher did not say.

**Why this priority**: This is the classroom use that typing alone does badly. A teacher who has already typed a student's name can talk through the rest of a report-card comment without hunting for the right box.

**Independent Test**: On the report-card page, type only the student name "Amina" and start voice. Say that Amina explains her thinking clearly and helps classmates start their work, and that she still rushes the last question. Confirm the name stays "Amina," the other notes appear in the matching fields, and the form submits itself and shows a comment that uses those notes. Repeat on a tool the teacher made, with its own fields, and confirm the same fill-and-submit behavior.

**Acceptance Scenarios**:

1. **Given** the report-card name is already "Amina" and the other fields are empty, **When** the teacher starts voice and talks through what is going well and what can improve, **Then** the name stays "Amina," the spoken notes are summarized into the matching fields, and the form submits without the teacher pressing the button.
2. **Given** a required field is still empty after the teacher pauses, **When** voice is still on, **Then** the form is not submitted and the teacher hears and sees a short question about what is missing.
3. **Given** the teacher says something that does not belong in any field, **When** the assistant responds, **Then** it asks which part they mean and does not place invented text in a field.
4. **Given** the teacher is on a tool they made, **When** they start voice and speak the details that tool asks for, **Then** those fields fill from what they said and the form submits once every required field is filled.
5. **Given** voice has submitted the form, **When** the result appears, **Then** voice stops listening, and a report-card comment or a custom-tool result is still kept only for this visit unless the teacher explicitly saves it.
6. **Given** the teacher ends voice before the form has enough, **When** voice stops, **Then** the fields keep what was typed or filled and the form is not submitted.

---

### User Story 3 - The same key, power, and quiet model note (Priority: P2)

Voice uses the key already selected for that page. A personal key stays on the teacher's device. A school key never reaches the teacher's device, the page, an error, or a usage review. Speak is shown only when the power level already selected for that page has a model that can hold a live spoken session. A weaker level is not used in its place, and the page does not ask the teacher to raise the level so that voice can appear. Changing to a level with no such model hides Speak. A finished spoken reply, and the written tool result after a voice submit, still carry the small quiet info control that names the model only on hover or focus.

**Why this priority**: Voice spends the same key as typing. It must not sneak onto a stronger model, a different key, or a screen where the teacher can read the school key.

**Independent Test**: With a personal key selected, start spoken chat and confirm the page never shows that key. With a school key selected, do the same and confirm the school key is never shown. Set the power level to one whose models cannot hold a live session and confirm Speak is absent. Set it to a level that can and confirm Speak is there.

**Acceptance Scenarios**:

1. **Given** a personal key is selected, **When** the teacher uses voice, **Then** that key is not sent to Teatime and is not shown on the page or in an error.
2. **Given** a school key is selected, **When** the teacher uses voice, **Then** the school key is not on the teacher's device and is not shown on the page, in an error, or in a usage review.
3. **Given** the selected power level has no model that can hold a live spoken session, **When** the teacher looks at chat or a tool form, **Then** Speak is not shown, including when a weaker or stronger level could do it.
4. **Given** the teacher changes to a power level that does have such a model, **When** the page updates, **Then** Speak is shown and uses a model from that selected level.
5. **Given** a spoken reply or a tool result produced after voice has appeared, **When** the teacher hovers or focuses its info control, **Then** it names the model that produced it, and the name is not shown otherwise.

---

### User Story 4 - A key that cannot talk says so (Priority: P2)

If the selected key has no live spoken model at the selected power level, Speak is not shown. The page does not switch to another key and does not imitate a live session by recording a clip and reading a written reply aloud. That absence does not count as the school key failing. A real live session that the service fails does count, once, the same way a failed written run does. Three such failures in a row show the school manager the existing flag, "The organizational key is failing." A later successful school run clears it. The flag never shows the key.

**Why this priority**: Not every key can hold a live conversation. A refusal must be understandable, and it must not look like the school key is broken.

**Independent Test**: Select a key or a power level that cannot hold a live session and confirm Speak is absent, nothing listens, and the key does not change. Cause three failed school live sessions and confirm the existing failure flag appears without the key. Confirm that hiding Speak did not change the flag.

**Acceptance Scenarios**:

1. **Given** the selected key has no live spoken model at the selected power level, **When** the teacher opens chat or a tool form, **Then** Speak is absent and another key is not used in its place.
2. **Given** Speak is hidden because the selected level cannot hold a live session, **When** the school manager checks the failure flag, **Then** that absence has not changed it.
3. **Given** a school voice attempt fails at the service three times in a row, **When** the school manager opens the school page, **Then** the flag says the organizational key is failing and the key is not shown.
4. **Given** that flag is showing, **When** a later school voice or written run succeeds, **Then** the flag clears.

### Edge Cases

- The browser has no microphone, or the teacher refuses the microphone. Voice does not start, and the page says in plain language that it needs the microphone. The form and the chat are otherwise unchanged.
- The teacher says nothing useful, or the sound cannot be understood. The assistant asks them to say it again. It does not fill a field and does not submit.
- The teacher edits a field by hand while voice is on. That edit stays unless they clearly say to change it.
- Voice submits a form, and the written run then fails. The filled fields remain, the failure is explained in plain language, and voice is no longer listening. A school failure of that written run still follows the existing failure flag.
- The teacher leaves the page or ends voice in the middle of a reply. Listening stops, no further fields change, and an unfinished tool form is not submitted.
- A spoken chat asks for a picture or a file and the selected key cannot make one. The teacher gets the same plain explanation they would get from typing, and voice does not switch keys.
- Two teachers in one school do not hear or see each other's voice.
- A usage review can show who used voice, which tool, and which provider, and token counts when the service reports them. It cannot include the audio or the words.
- A school-assigned tool that has no form yet has no voice control, because there are no fields to fill.
- The school's access is paused, or the selected school key is missing. Voice does not create a way around that.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Chat MUST offer a spoken mode only when the selected power level has a live spoken model. The mode is off until the teacher starts it, and the page MUST offer a clear way to end it.
- **FR-002**: In spoken chat, the teacher MUST be able to speak a request and hear the reply. The same words MUST appear in the conversation.
- **FR-003**: While a spoken reply is playing, the teacher MUST be able to talk over it and the live session MUST stop that reply and hear the new speech. The page MUST NOT fake this by only silencing a finished recording.
- **FR-004**: A spoken chat exchange MUST remain in the conversation as words when the teacher opens it again. The sound MUST NOT be kept or replayed.
- **FR-005**: A picture or file request made during spoken chat MUST follow the same result and refusal rules as a typed chat message. Voice MUST NOT switch keys to produce it.
- **FR-006**: The report-card form and the form of a tool the teacher made MUST offer voice while the teacher is looking at that form, and only when the selected power level has a live spoken model.
- **FR-007**: Tool voice MUST know the tool, its fields, which fields are required, and which fields already contain text.
- **FR-008**: Tool voice MUST summarize what the teacher said into the matching empty fields, and the teacher MUST see those fields change while voice is on.
- **FR-009**: A field the teacher already filled MUST stay unchanged unless the teacher clearly says to change it.
- **FR-010**: Tool voice MUST NOT put details into a field that the teacher did not say, and MUST NOT invent grades, awards, behaviour, or other facts.
- **FR-011**: When the teacher has finished speaking and every required field contains something they provided, the form MUST submit itself. It MUST NOT submit in the middle of the teacher speaking, and it MUST NOT submit while a required field is still empty.
- **FR-012**: If a required field is still empty, or a remark does not belong to a known field, voice MUST ask a short question that the teacher hears and sees, and MUST NOT submit.
- **FR-013**: Ending voice before the form has enough MUST leave the current fields in place and MUST NOT submit the form.
- **FR-014**: After voice submits a form, voice MUST stop listening. The written result MUST follow the existing rule that student work stays only for this visit unless the teacher explicitly saves it.
- **FR-015**: Voice MUST use the key already selected for that page. A personal key MUST stay on the teacher's device. A school key MUST NOT reach the teacher's device, the page, an error, or a usage review.
- **FR-016**: Speak MUST be shown only when the selected power level itself has a model that can hold a live spoken session. Voice MUST NOT step down to a weaker level, MUST NOT ask the teacher to use a stronger level, and MUST NOT imitate a live session with a separate recording, transcription, and read-aloud.
- **FR-017**: The live session MUST be the provider's own spoken session for that model. A personal key stays on the teacher's device for that session. A school session is relayed by the server that already holds the school key, and the browser receives a short-lived ticket rather than the key.
- **FR-018**: A spoken reply, and a written tool result produced after a voice submit, MUST offer the quiet info control that names the model which produced it, and MUST NOT show the model name otherwise. Text placed into a form field MUST NOT carry its own model name.
- **FR-019**: If the selected key or the selected power level cannot hold a live spoken session, Speak MUST stay hidden. The page MUST NOT switch to another key. If the microphone is unavailable after the teacher starts a session that was offered, the page MUST say so in plain language and MUST stop.
- **FR-020**: Hiding Speak because no live model is available at the selected level MUST NOT change the school's repeated-failure flag.
- **FR-021**: A school voice attempt that fails at the service MUST count once toward the existing failure flag, in the same way a failed school written run does. Three failures in a row MUST show "The organizational key is failing." A later successful school run MUST clear the flag. The flag MUST NOT show the key.
- **FR-022**: A usage review of voice MUST identify the teacher, the tool, and the provider, and token counts only when the service reports them. It MUST NOT include the audio or the words.

### Key Entities

- **Spoken exchange**: The words a teacher said in chat and the words they heard back. Kept in that teacher's conversation. The sound is not kept.
- **Tool voice turn**: A temporary listen on one form. It can change the fields on that page and can submit the form. It is not a saved conversation.
- **Form field**: A box the tool already asks the teacher to fill. Voice may summarize speech into it. Required fields decide when the form can submit itself.
- **Selected key**: The personal or school key already chosen for the page. Voice does not choose a different one.
- **Power level**: The teacher's saved level for that tool. Speak appears only when that level has a live spoken model.
- **Failure flag**: The school manager's existing signal that the school key has failed three times in a row. A failed school live session counts. Hiding Speak does not.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher can start spoken chat, say one short request, hear a spoken reply, and read the same words in the conversation without typing.
- **SC-002**: After that chat is reopened, the words are still visible and the sound does not play.
- **SC-003**: On the report-card page, a teacher who typed only the student name can speak the remaining notes and get a comment without pressing the button. The comment uses the name they typed and the notes they spoke, and it does not add facts they did not say.
- **SC-004**: On a tool the teacher made, speaking the required details fills those fields and submits the form. Ending voice early leaves the fields and does not submit.
- **SC-005**: When the saved level has no live spoken model, Speak is absent on chat and on a tool form, even if another level could speak. Changing to a level that has such a model shows Speak, and that session uses a model from the selected level.
- **SC-006**: A key with no live spoken model shows no Speak control and does not switch keys. A started session that cannot use the microphone explains that in plain language and stops.
- **SC-007**: A search of the page, the conversation, any error, and a usage review finds no school key and no personal key. The usage review also finds no audio and no spoken words.
- **SC-008**: After three failed school voice attempts in a row, the school manager sees the existing failure flag. One later successful school run clears it.

## Assumptions

- Spoken chat and voice on a form are the whole of this feature. The teacher starts each one on purpose. Voice is not always on, and the choice is not remembered on another device.
- The tool forms in scope are the report-card form and the form of a tool the teacher already made. Describing a new tool, changing a tool, renaming a tool, and a school tool that has no form yet are out of scope.
- The try page is out of scope. It is not one of the teacher tools.
- There is no choice of speaking voice. The reply uses one understandable voice.
- This is one teacher at a time. Group voice, and sharing a live voice session, are out of scope.
- A field summary is a short restatement of what the teacher said, placed in the field that matches it. It is not a new piece of student work beyond those words.
- "Enough to submit" means every required field has text the teacher typed or spoke. Optional fields may stay empty. The form waits until the teacher has finished the current thing they are saying.
- The written result after submit follows today's rules. A report-card comment and a custom-tool result stay on the page for this visit unless the teacher explicitly saves them. Chat words are kept, as chat is kept today.
- Voice is the provider's live spoken session, the same kind of two-way session OpenAI GPT-Live and Gemini Live offer. A recording that is transcribed and then read aloud is not this feature. Gemini is not a connected key today, so no Gemini session is built, and Grok is not given a homemade substitute.
- Voice uses the key selected for that page and a live spoken model at the power level saved for that tool. It does not add a separate Teatime speech account.
- A picture or file asked for during spoken chat follows today's chat rules, including the plain refusal when the selected key cannot make one.
- This feature does not add billing, a new classroom tool, a model re-sorter, or a way to share a My Tool.
