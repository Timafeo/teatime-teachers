# Feature Specification: Choose Chat Files

**Feature Branch**: `008-choose-chat-files`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "When a file is first added to a chat, write a short private description of what kind of document it is. On a later message, always use the files just attached, and decide from those descriptions which earlier files are still needed. Do not send earlier student work again just because it is still in the chat."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A file is described once, in private (Priority: P1)

A teacher adds a file to a chat for the first time. Before the reply that uses it, the product reads the file enough to write one short sentence about what kind of document it is. That sentence is kept with the file for the model only. The teacher never sees it: not as a message, not beside the file, not in a control, and not in the reply. The file they attached is still used for the reply they asked for.

**Why this priority**: Later turns can only avoid the wrong files if each file has a description that was made while the file was new.

**Independent Test**: In a new chat, attach a mark scheme and a student paper and ask for a grade. Confirm a grade arrives, both files remain on the message, and no extra message appears that describes the files.

**Acceptance Scenarios**:

1. **Given** a new chat, **When** the teacher attaches a file and asks for something that uses it, **Then** the reply uses that file and the description is nowhere the teacher can read.
2. **Given** the same file is still in the chat, **When** the teacher sends a later message, **Then** the file is not read again only to recreate its description.
3. **Given** the short read cannot be made, **When** the teacher has attached a file and asked for a reply, **Then** the reply still proceeds and the file remains on the message.

---

### User Story 2 - The next paper uses the mark scheme, not the previous paper (Priority: P1)

A teacher has already attached a mark scheme and one student paper, and has received a grade. They attach a different student's paper and ask for a grade. The new paper is used. The mark scheme is used. The earlier student paper stays in the chat for the teacher to open, and it is not sent with the new request.

**Why this priority**: This is the case a teacher meets while marking a set. Sending every earlier paper makes the later grades slow and unreliable.

**Independent Test**: Grade one paper against a mark scheme. Attach a second, different paper and ask for a grade without attaching the mark scheme again. Confirm the second grade follows the mark scheme and does not treat the first student's work as part of the second paper.

**Acceptance Scenarios**:

1. **Given** a mark scheme and a graded student paper are already in the chat, **When** the teacher attaches a new student paper and asks for a grade, **Then** the new paper and the mark scheme are the files used, and the earlier student paper is not sent.
2. **Given** the teacher attaches one or more files on the latest message, **When** the request is sent, **Then** every file on that latest message is used.
3. **Given** earlier written grades are still visible in the chat, **When** a new paper is graded, **Then** those earlier grades are not treated as this student's answers or score unless the teacher asks to compare them.

---

### User Story 3 - A long run of papers stays the same shape (Priority: P2)

A teacher grades many papers in one chat, one after another, against the same mark scheme. Each new request uses the mark scheme and the paper just attached. It does not gather the most recent pile of student papers and send those instead of the mark scheme.

**Why this priority**: A class set is longer than a couple of papers. The choice has to hold for the tenth paper, not only the second.

**Independent Test**: After a mark scheme and several graded papers, attach another new paper and ask for a grade. Confirm the mark scheme is still used and the earlier papers are not sent with it.

**Acceptance Scenarios**:

1. **Given** a mark scheme and several earlier student papers are in the chat, **When** the teacher attaches one new paper and asks for a grade, **Then** the files used are the mark scheme and the new paper.
2. **Given** more files are already in the chat than one request can carry, **When** a later request is sent, **Then** the number of files sent does not rise above the number one send can already carry, and the files just attached are kept ahead of earlier files.

---

### User Story 4 - Either key, and the same chat limits (Priority: P2)

A personal key and a school key both describe a new file and both choose earlier files the same way. A key that cannot read files shows the sentence the teacher already sees, and no description is attempted. Describing a file or choosing files does not raise the power level on its own. The description is not kept in a usage record.

**Why this priority**: Marking happens on both keys. A private description must not become a new place where student work is logged.

**Independent Test**: Repeat one second-paper grade on a school key. On a key that cannot read files, attach a file and confirm the existing sentence and that no description message appears.

**Acceptance Scenarios**:

1. **Given** a personal key or a school key is selected, **When** the teacher grades a later paper against a mark scheme already in the chat, **Then** the key does not change and the earlier student paper is not sent.
2. **Given** the selected key cannot read files, **When** the teacher attaches a file, **Then** they see "Pictures and files need an OpenAI key." and no description is written.
3. **Given** a file was described or earlier files were chosen, **When** a usage record is written, **Then** that record does not contain the description, the file, the teacher's words, or the reply.

### Edge Cases

- The latest message attaches as many files as one send can carry. Those files are used, and no earlier file is added past that limit.
- A description names the kind of document. It does not record a student's answers, a score, or a name.
- Two files with the same filename can still be told apart by their descriptions. A file whose description could not be written is known by its filename only. If that filename does not show whether it is still needed, it may be included while room remains.
- The teacher asks to compare the new paper with an earlier paper. The earlier paper may be sent because the request refers to it.
- A file the assistant created is not given this description, and it is not one of the files this choice sends.
- Spoken mode, the report card, a custom tool, the page where a teacher describes a tool, and a school tool with no form do not gain this description.
- Saying the key cannot read files, skipping a description because the short read failed, or leaving the power level unchanged does not count as a failed school file read. A school read of the files that were chosen still counts as a school file read does today.
- Pictures keep the picture behavior they already have. This feature does not choose which picture to change.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The first time a teacher adds a file to a chat, the product MUST keep one short description of what kind of document it is, stored with that file.
- **FR-002**: The description is for the model only. It MUST NOT appear anywhere the teacher can read, including a message, the file's name, a control, or the reply. The file MUST remain on the teacher's message, and the teacher MUST still be able to open it.
- **FR-003**: The description MUST name the kind of document. It MUST NOT record a student's answers, a score, or a name.
- **FR-004**: A file that already has a description MUST NOT be read again only to write that description another time.
- **FR-005**: If the description cannot be written, the file MUST still be kept and the teacher's request MUST still proceed. The file is then known by its filename.
- **FR-006**: Every file attached to the latest message MUST be sent with that request.
- **FR-007**: Earlier teacher files MUST be sent only when the request still depends on them. An earlier student paper MUST NOT be sent with a new student paper unless the teacher asks to use or compare that earlier paper.
- **FR-008**: A standing reference already in the chat, such as a mark scheme, MUST still be sent with a later paper that depends on it, without the teacher attaching it again.
- **FR-009**: The number of files sent MUST NOT exceed the number one send can already carry. Files on the latest message take the room first.
- **FR-010**: A written result about an earlier file MUST NOT be treated as the current student's answers or score unless the teacher asks for a comparison.
- **FR-011**: The description and the choice of files MUST NOT be written into a usage record, and the usage record MUST NOT gain the file, the teacher's words, or the reply.
- **FR-012**: A personal key and a school key MUST both be able to describe a new file and choose earlier files. The selected key MUST NOT change. A personal key MUST remain where a personal key already stays. A school key MUST remain where a school key already stays.
- **FR-013**: When the selected key cannot read files, the teacher MUST see "Pictures and files need an OpenAI key." and no description is written.
- **FR-014**: Describing a file or choosing earlier files MUST NOT ask the teacher to raise the power level. A file read that the teacher actually asked for keeps the power-level question it already has.
- **FR-015**: Spoken mode, the report card, a saved custom tool, the page where a teacher describes a tool, and a school tool with no form MUST NOT gain a file description from this feature.

### Key Entities

- **Chat file**: A file the teacher attached to a chat message. It can be opened again later. It is the thing that may receive one description.
- **File description**: One short sentence, kept with that file, saying what kind of document it is. It is not a reply and not a usage record.
- **Chosen files**: The files on the latest message, plus any earlier teacher files the request still depends on, up to the number one send can already carry.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first request that attaches a mark scheme and a student paper produces a grade, leaves both files on the teacher's message, and adds no message that only describes the files.
- **SC-002**: A second student paper, attached alone and graded in that same chat, is graded from the mark scheme and that new paper. The first student paper is not sent with the request.
- **SC-003**: After several graded papers, one more new paper is still graded from the mark scheme and that new paper. The request does not switch to sending the most recent pile of student papers instead of the mark scheme.
- **SC-004**: In a check of a description that cannot be written, a key that cannot read files, and a usage record after a school grade, the teacher still gets the file behavior for that case, and the usage record contains no description, file, prompt, or reply.

## Assumptions

- Chat is the only place a teacher file receives this description. Tool pages and spoken mode stay as they are.
- One send still carries at most five files, and a file attached on the latest message counts toward that five before any earlier file is added.
- The teacher does not label files by hand. The description is written from the file, and the later choice is made from those descriptions and the teacher's latest words.
- A description that cannot be written does not block the reply. The filename is enough to continue.
- Pictures continue to follow the picture behavior already specified. This feature chooses document files for a written or file reply.
- A key that cannot read files uses the sentence the teacher already sees.
- The power-level promise is unchanged. This feature does not add a new question and does not raise the level in order to describe a file.
- No new classroom tool is created for this feature.
