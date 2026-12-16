# Feature Specification: Edit Source Pictures

**Feature Branch**: `007-edit-source-pictures`

**Created**: 2026-11-21

**Status**: Draft

**Input**: User description: "What pathway do we take so a picture the teacher passes in can be recognized and changed, including a request to recreate that picture, instead of producing an unrelated picture?"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Recreate or change the picture in front of them (Priority: P1)

A teacher starts a new chat, attaches one picture, and asks to recreate it or to change something in it. The picture that comes back is that picture. A recreation is recognizable as the same picture. A change shows what they asked for, and the rest of the picture stays recognizable. The product does not throw the picture away and invent a different one from the words alone.

**Why this priority**: This is the failure a teacher meets today. "Recreate this image" on a fresh picture returns a picture that has nothing to do with the one they attached.

**Independent Test**: In a new chat, attach one picture of a known subject and say "recreate this image." Confirm the result is recognizable as that picture. Then say "make the background blue" is covered by a later story; for this story, attach a second known picture in a new chat and say "change the background to blue." Confirm the subject is still recognizable and the background is blue.

**Acceptance Scenarios**:

1. **Given** a new chat and one attached picture, **When** the teacher says "recreate this image," **Then** the picture that comes back is recognizable as the attached picture.
2. **Given** a new chat and one attached picture of a person or object, **When** the teacher asks to change one thing, such as the background color, **Then** that change is visible and the person or object is still recognizable.
3. **Given** the teacher attached a picture and asked to recreate or change it, **When** the result arrives, **Then** it is a picture on the message, the teacher can open it again after leaving the chat, and the quiet info control names what produced it.
4. **Given** the picture cannot be changed, **When** the teacher has asked to recreate or change it, **Then** they see "The picture could not be changed." and they do not receive a substitute picture.

---

### User Story 2 - Ask what the picture shows (Priority: P1)

A teacher attaches a picture, or refers to a picture already in the chat, and asks a question about it. The written answer uses a detail that is visible in the picture and is not in the filename or in the teacher's words. The chat does not also add a new picture.

**Why this priority**: Recognition and modification are the two things the teacher asked for. A question about a picture is not a request to draw a new one.

**Independent Test**: Attach a picture that contains a detail the teacher does not type, such as a blue kettle, and ask what color the kettle is. Confirm the answer says blue, and confirm no new picture was added.

**Acceptance Scenarios**:

1. **Given** an attached picture, **When** the teacher asks what is in it, **Then** the written answer includes a detail that is visible only in the picture.
2. **Given** the teacher asked a question about a picture, **When** the reply arrives, **Then** the chat has a written answer and no new picture.
3. **Given** a picture is attached and the teacher sends no other words, **When** the message is sent, **Then** the result is a written reply that uses the picture, as it does today, and the picture is not recreated.

---

### User Story 3 - Keep changing the same picture (Priority: P2)

After a picture has been recreated or changed, the teacher asks for another change, such as "now make the sky orange," without attaching the picture again. That next picture starts from the picture just produced. It does not start over from the words of the first request, and it does not become an unrelated picture.

**Why this priority**: A teacher changes a picture in steps. Each step has to keep the picture they are looking at.

**Independent Test**: Recreate an attached picture, then send "make the background blue," then send "add a red hat." Confirm each result is still the same subject, the background is blue in the second result, and the red hat is present in the third.

**Acceptance Scenarios**:

1. **Given** the assistant just produced a picture from one the teacher attached, **When** the teacher asks for one further change and does not attach a new picture, **Then** the next picture starts from the one just produced and shows that change.
2. **Given** several pictures are already in the chat, **When** the teacher says "this picture" and attaches a new one, **Then** that new attachment is the picture that is recreated or changed.
3. **Given** several pictures are already in the chat and the teacher does not attach a new one, **When** they say "this picture" or "it," **Then** the latest picture in the chat is the one that is changed.
4. **Given** the teacher names more than one picture already in the chat, such as asking to put something from the second onto the first, **When** the result arrives, **Then** the result uses each picture they named.

---

### User Story 4 - A new picture, and either key (Priority: P2)

A teacher who asks for a picture and is not talking about one already in the chat still gets a new picture from their words, as they do today. An older unrelated picture is not forced into it. The selected key stays selected. A personal key and a school key can both recreate or change a picture. If the selected power level cannot make or change a picture, the teacher is asked before a stronger level is used. Saying no leaves the level as it was and makes no picture. A key that cannot work with pictures shows the sentence the teacher already sees for that case, and no picture is made.

**Why this priority**: Fixing recreation must not turn every picture request into an edit, and it must not split personal and school keys into two behaviors.

**Independent Test**: In a chat with no picture, say "draw a cat" and confirm the result is a cat. In a chat that already has an unrelated picture, say "draw a cat" and confirm the result is a cat rather than a change of the earlier picture. Repeat one recreate with a school key. Set a power level that cannot make a picture, say no when asked, and confirm no picture was made and the level is unchanged.

**Acceptance Scenarios**:

1. **Given** a chat with no picture, **When** the teacher asks for a new picture, **Then** the result is a picture of what they asked for.
2. **Given** a chat that already has a picture, **When** the teacher asks for a different picture and does not refer to the one already there, **Then** the result is that new picture and the earlier picture is left as it was.
3. **Given** the words refer to a picture and the chat has none, **When** the teacher sends, **Then** they see "There is no picture to use." and no picture is made.
4. **Given** a personal key or a school key is selected, **When** the teacher recreates or changes a picture, **Then** the key does not change and the result is recognizable as that picture.
5. **Given** the selected power level cannot make or change a picture but a stronger level can, **When** the teacher is asked and says no, **Then** no picture is made and the saved level stays as it was.
6. **Given** the selected key cannot work with pictures, **When** the teacher asks to recreate or change one, **Then** they see "Pictures and files need an OpenAI key." and no picture is made.

### Edge Cases

- The teacher asks to change one part of a picture. The rest of the picture stays recognizable. The product does not redraw the whole picture as a new subject.
- The teacher attaches a picture and also asks a written question and a change in the same send. The written answer looks at the picture, and the changed picture is made from that same picture.
- The teacher removes an attached picture before sending. That picture is not recreated or changed.
- A picture the assistant already made stays the picture it was. A later change adds a new picture. It does not overwrite the earlier one.
- More pictures than one send can already carry are refused in the same way as today. A picture counts as one of those files.
- Spoken mode does not attach or change a picture. A picture already attached is included when the teacher sends a typed message.
- The report card, a custom tool, the page where a teacher describes a tool, and a school tool with no form do not gain a picture-changing result from this feature. A picture attached there is still used for the written result, as today.
- A usage record does not keep the picture, the teacher's words, or the result.
- Saying there is no picture to use, refusing a stronger power level, or telling the teacher the key cannot work with pictures does not count as a failed school picture. A school attempt that cannot change the picture is handled like a school picture that fails today.
- The written answer is not offered as a downloadable document. The changed picture is a real picture.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When the teacher asks to recreate or change a picture that is in the chat, the new picture MUST be made from that picture together with their words.
- **FR-002**: The product MUST NOT discard the picture and replace it with a filename, a count of pictures, or a written stand-in before making the new picture.
- **FR-003**: A recreation that asks for no other change MUST be recognizable as the same picture, including its subject and arrangement.
- **FR-004**: A change MUST show what the teacher asked to change. What they did not ask to change MUST stay recognizable.
- **FR-005**: If that picture cannot be changed, the teacher MUST see "The picture could not be changed." The product MUST NOT substitute a picture made from the words alone.
- **FR-006**: A follow-up that changes "this picture" or "it" MUST start from the picture that phrase refers to. With a new attachment, that attachment is the picture. With no new attachment, the latest picture in the chat is the picture.
- **FR-007**: When the teacher names more than one picture already in the chat, the result MUST be able to use each picture they named, up to the number of pictures one send can already carry.
- **FR-008**: A written question about a picture MUST be answered by looking at that picture. The answer MUST be able to include a detail that is visible only in the picture. The question MUST NOT also create a new picture.
- **FR-009**: Attaching a picture and sending no other words MUST stay a written reply that uses the picture. It MUST NOT recreate the picture.
- **FR-010**: A request for a new picture that does not refer to a picture already in the chat MUST be made from the teacher's words. An older unrelated picture MUST NOT be forced into it.
- **FR-011**: When the words refer to a picture and the chat has none, the teacher MUST see "There is no picture to use." and no picture MUST be made.
- **FR-012**: The changed picture MUST stay on its message. Opening the chat later MUST show it, and the teacher MUST be able to open it again. The quiet info control MUST name what produced it.
- **FR-013**: The selected key MUST stay selected. A personal key and a school key MUST both be able to recreate or change a picture. The product MUST NOT switch keys in order to do it.
- **FR-014**: When the selected power level cannot make or change a picture, the product MUST follow the existing power-level rule: use a weaker level quietly when one can, and ask the question already used before a stronger level makes a picture. A refusal MUST leave the saved level unchanged and MUST NOT make a picture.
- **FR-015**: When the selected key cannot work with pictures, the teacher MUST see "Pictures and files need an OpenAI key." and no picture MUST be made.
- **FR-016**: A usage record MUST NOT store the picture, the teacher's words, or the result.
- **FR-017**: A personal key MUST remain where a personal key already stays. A school key MUST remain where a school key already stays. This feature MUST NOT move either one.
- **FR-018**: The report card, a saved custom tool, the page where a teacher describes a tool, spoken mode, and a school tool with no form MUST NOT gain a picture-changing result from this feature.

### Key Entities

- **Source picture**: A picture already in the chat. It is either a picture the teacher attached or a picture the assistant made. A recreate or a change starts from one or more of these.
- **Changed picture**: The picture produced from a source picture and the teacher's words. It is kept on the assistant's message. It does not replace the source picture.
- **Picture request**: What the teacher is asking. A question looks at the picture and writes an answer. A recreate or a change makes a changed picture. A request that does not refer to a picture makes a new picture from the words.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a new chat, one attached picture and the words "recreate this image" produce a picture a viewer can match to the original subject and arrangement. An unrelated picture is a failure.
- **SC-002**: A single requested change, such as the background color, is visible in the result, and the original subject is still recognizable.
- **SC-003**: A written question about a detail that appears only in the picture is answered with that detail, and the chat gains no new picture.
- **SC-004**: Two follow-up changes in a row, with no new attachment, each remain the same subject and each show the change just requested.
- **SC-005**: "Draw a cat" in a chat with no picture produces a cat. The same request in a chat that already has an unrelated picture still produces a cat.
- **SC-006**: In a check of a missing picture, a picture that cannot be changed, a refused stronger power level, and a key that cannot work with pictures, each ends with the plain sentence for that case and no substitute picture.

## Assumptions

- The pathway is fixed by the request. A question looks at the picture. A recreate or a change is made from that picture, not from a description substituted for it. A later change starts from the picture just produced. A new picture that does not refer to one already in the chat is made from the words alone.
- The teacher says what to change in words. This feature does not add a drawing tool, a painted mask, or a new control for marking part of a picture.
- "This picture" with a new attachment means that attachment. Without a new attachment, it means the latest picture in the chat, whether the teacher attached it or the assistant made it.
- One send still carries at most five files, and a picture counts as one, as it does today. This feature does not raise that limit.
- A picture too large to keep is still refused before send, as it is today.
- Chat is the place a picture is recreated or changed. Tool pages keep the written result they already produce.
- Spoken mode is unchanged. It does not attach or change a picture.
- The power-level promise is unchanged. Live voice remains the only case that does not ask before a stronger level, and this feature does not offer picture changes through spoken mode.
- A key that cannot work with pictures uses the sentence the teacher already sees. The product does not switch to another key.
- No new classroom tool is created for this feature.
