# Feature Specification: Upload Teacher Files

**Feature Branch**: `006-upload-teacher-files`

**Created**: 2026-11-21

**Status**: Draft

**Input**: User description: "Currently the teacher cannot upload files. This needs to work on the tool pages and in chat."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Attach a file in chat (Priority: P1)

A teacher is in a chat and wants the assistant to use a file they already have, such as a worksheet, a short reading, or a photo of student work. They attach the file, see its name, and can remove it before sending. When they send, the reply uses what is in the file. The file stays with that message. Leaving and coming back shows the same name, and the teacher can open the file again. The chat still keeps the words, as it does today.

**Why this priority**: Chat is where a teacher already continues a piece of work. Without an attachment, they have to paste or retype the file.

**Independent Test**: In a chat, attach a one-page reading that names a story, ask for a three-question quiz on that story, and confirm the questions match the reading. Leave and reopen the chat. Confirm the file name is still on the message and the file can be opened again.

**Acceptance Scenarios**:

1. **Given** a teacher is in a chat, **When** they attach one accepted file and send a question about it, **Then** the reply uses what is in the file and the message shows the file name.
2. **Given** a file is attached but not yet sent, **When** the teacher removes it, **Then** the next send does not include that file.
3. **Given** a chat message already has an attached file, **When** the teacher leaves and opens the same chat again, **Then** the file name is still there and the file can be opened again.
4. **Given** the assistant writes a reply about an attached file, **When** the teacher looks at the reply, **Then** the quiet info control still names what produced the reply, and the teacher's file is not presented as that name.

---

### User Story 2 - Attach a file on a tool page (Priority: P1)

A teacher is on a tool that asks for a few fields and then writes a result. They can attach a file in the same way as in chat. The result uses the file together with what they typed. The file does not replace a required field, and it does not overwrite text they already typed. The result stays on the page for this visit and is not saved unless the teacher saves it, as today. Leaving the page drops the attached file. It does not appear in their chats.

**Why this priority**: The report card and a teacher's own tools are the other place work is sent. An upload that exists only in chat would leave those pages unchanged.

**Independent Test**: On the report card page, type the student name "Amina", attach a short note that says she explains her thinking clearly, and produce a comment. Confirm the comment uses that note and the name stays "Amina". Leave the page and confirm the file is gone. Repeat on a saved custom tool, attaching a file that matches one of its fields, and confirm the written result uses the file.

**Acceptance Scenarios**:

1. **Given** a teacher is on the report card page, **When** they attach an accepted file and produce a comment, **Then** the comment uses the file and the fields they typed are unchanged.
2. **Given** a required field is still empty, **When** the teacher attaches a file and tries to produce a result, **Then** the page still asks for that field and does not treat the file as a filled field.
3. **Given** a result was produced from an attached file, **When** the teacher leaves the tool page, **Then** the file is not kept and does not appear in chat.
4. **Given** a teacher opens a tool they made, **When** they attach a file and run it, **Then** the written result uses the file in the same way the report card does.

---

### User Story 3 - Refuse a file the page cannot take (Priority: P2)

A teacher sometimes picks the wrong kind of file, a file that is too large to keep, or a sixth file when five are already attached. The page says so in plain language before anything is sent. The message or form they already filled stays, and they can send it without the refused file. Files with the same name all stay, and the teacher can tell them apart.

**Why this priority**: A refused file must not be sent as if it had been read, and it must not wipe the work already on the page.

**Independent Test**: Try a file of a kind the page does not accept, a file too large to keep, and a sixth file. Confirm each one is refused in plain language, nothing is sent for that file, and the text already on the page is still there.

**Acceptance Scenarios**:

1. **Given** a teacher picks a kind of file the page does not accept, **When** they try to attach it, **Then** they see a plain sentence and the file is not attached.
2. **Given** a teacher picks a file too large to keep, **When** they try to attach it, **Then** they see a plain sentence and the file is not attached.
3. **Given** five files are already attached, **When** the teacher tries to attach another, **Then** the page refuses the sixth and the first five stay.
4. **Given** two attached files share a name, **When** the teacher looks at them, **Then** both are listed and can be told apart.

---

### User Story 4 - The same attach works for either key (Priority: P2)

The teacher uses whichever key is already selected, personal or school. Attaching a file does not switch keys. If the selected power level cannot read that file, the teacher is asked before a stronger level is used, in the same way other work asks. Saying no does not send the file as if it had been read. If a weaker level can read it, the page uses that weaker level quietly and does not announce the change. If the selected key cannot use that kind of file at all, the teacher sees a plain sentence and the file is not treated as read.

**Why this priority**: A school key and a personal key must not grow two different upload rules. The power-level promise already covers work the selected level cannot do.

**Independent Test**: With a personal key, attach an accepted file in chat and confirm a reply that uses it. Switch to a school key and repeat on the report card page. Then set a power level that cannot read the file, confirm the page asks before using a stronger level, choose no, and confirm the file was not treated as read.

**Acceptance Scenarios**:

1. **Given** a personal key is selected, **When** the teacher attaches a file in chat or on a tool page, **Then** the reply uses the file and the key does not change.
2. **Given** a school key is selected, **When** the teacher attaches a file in chat or on a tool page, **Then** the reply uses the file in the same way and the key does not change.
3. **Given** the selected power level cannot read the file but a stronger level can, **When** the teacher is asked and says no, **Then** the file is not treated as read and the level they saved stays as it was.
4. **Given** the selected key cannot use that kind of file, **When** the teacher sends, **Then** they see a plain sentence and the file is not treated as read.

### Edge Cases

- The teacher attaches a file and then sends a message with no other words. The file is still part of what the assistant receives.
- The teacher attaches a file on a tool page and leaves a required field empty. The page asks for the field. The file does not count as that field.
- The teacher removes one of several attached files and sends. Only the files that remain are used.
- A chat already contains a file the assistant made. Attaching a teacher file does not replace or rename that earlier file.
- The written reply is not offered as a downloadable document. A file the teacher attached stays the file they attached. A file the assistant makes is still a real file, as today.
- Spoken mode does not attach a file. A file already attached is included when the teacher sends a typed message.
- A usage record for the request does not keep the file or the reply.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A teacher MUST be able to attach a file before sending in chat, on the report card page, and on a saved custom tool.
- **FR-002**: The attach action MUST look and behave the same way in those places. A teacher MUST NOT learn a separate way to attach a file for chat and for a tool.
- **FR-003**: One send MUST accept at most five files. A picture counts as one of those files.
- **FR-004**: The page MUST accept a Word document, a spreadsheet, a slide deck, a PDF, plain text, and a PNG or JPEG picture.
- **FR-005**: The page MUST refuse any other kind of file, and any file too large to keep, in plain language, before the request is sent.
- **FR-006**: A refused file MUST leave the text already on the page in place, and the teacher MUST be able to send that text without the refused file.
- **FR-007**: Before sending, the teacher MUST see each attached file's name and MUST be able to remove any one of them.
- **FR-008**: A chat MUST keep an attached file with the message that sent it. Opening that chat later MUST show the name and MUST let the teacher open the file again.
- **FR-009**: A tool page MUST use an attached file only for that visit. Leaving the page MUST drop the file. The file MUST NOT appear in the teacher's chats.
- **FR-010**: A tool result MUST stay unsaved unless the teacher saves it, as it does today. Attaching a file MUST NOT become a saved copy of student work.
- **FR-011**: The reply MUST use the contents of the attached file. It MUST NOT add facts that are not in the file or in what the teacher wrote.
- **FR-012**: An attached file MUST NOT fill or replace a tool field. Required fields MUST still be required.
- **FR-013**: The selected key MUST stay selected. A personal key and a school key MUST both accept the same attach action. The product MUST NOT switch keys in order to read the file.
- **FR-014**: When the selected power level cannot read the file, the product MUST follow the existing power-level rule: use a weaker level quietly when one can read it, and ask before using a stronger level. A refusal MUST leave the saved level unchanged and MUST NOT treat the file as read.
- **FR-015**: When the selected key cannot use that kind of file at all, the teacher MUST see a plain sentence and the file MUST NOT be treated as read.
- **FR-016**: A usage record MUST NOT store the file, the teacher's words, or the reply.
- **FR-017**: Attached files that share a name MUST all remain, and the teacher MUST be able to tell them apart.
- **FR-018**: The quiet info control MUST still name what produced the reply. The teacher's file MUST NOT be shown as that name.

### Key Entities

- **Attached file**: A file the teacher chose. It has a name, a kind, and its contents. It belongs to one chat message or to one tool visit, and a send has at most five.
- **Chat message**: The words the teacher sent, plus any files attached to that send. The chat keeps both.
- **Tool visit**: The fields on the page for this visit, plus any files attached for this run. The files last only until the teacher leaves the page.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher can attach one accepted file and send it from chat in under one minute.
- **SC-002**: That same teacher can attach a file on the report card page and on a saved custom tool without a second set of steps.
- **SC-003**: After leaving and reopening a chat, the attached file is still named on its message and can be opened again.
- **SC-004**: After leaving a tool page, the attached file is gone and is not listed in the teacher's chats.
- **SC-005**: In a check of a wrong kind of file, a file too large to keep, and a sixth file, each one is refused before send, in plain language, and the text already on the page remains.
- **SC-006**: A reply asked to use an attached file includes a detail that is in the file and does not include a detail that is not in the file or in what the teacher wrote.

## Assumptions

- "Tool pages" means the report card page and a custom tool the teacher runs. The page where a teacher describes a new tool, the try page, and a school tool that has no form are out of this feature.
- Five files is the most one send can carry. That limit is for files the teacher attaches. It is separate from how many files the assistant can make in a reply.
- A file too large to keep means larger than a file the chat can already keep. The page does not offer a larger upload than the conversation can hold.
- A picture the teacher attaches is one of the five files. It is not a picture the assistant makes.
- An attached file adds context. It does not auto-fill tool fields and does not skip required fields.
- Spoken mode is unchanged. It does not attach a file. A file already attached goes with a typed send.
- A key that cannot read documents tells the teacher in plain language. The product does not switch to another key.
- Files the assistant already makes stay as they are. This feature adds the file the teacher brings.
- No new classroom tool is created for this feature.
