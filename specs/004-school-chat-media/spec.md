# Feature Specification: School Chat Pictures and Files

**Feature Branch**: `004-school-chat-media`

**Created**: 2026-11-17

**Status**: Draft

**Input**: User description: "A school OpenAI key can generate a picture or a real file in chat, the same way a personal OpenAI key does, while the key stays on the server."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A school chat can make a picture (Priority: P1)

A teacher whose active key is the school's OpenAI key types one chat message that asks for a picture and sends it. There is no separate picture button. The picture appears in that conversation. The school key is not on the teacher's device, not in the conversation, and not in any message the teacher can read.

**Why this priority**: A school that shares one key cannot offer chat pictures today. The teacher is told to use a personal key instead, so a school that has not asked teachers to bring their own keys cannot get a picture at all.

**Independent Test**: With the school's OpenAI key active, send "Draw a simple picture of a frog on a lily pad." Confirm a picture appears in the conversation, reopening the conversation still shows it, and neither the page nor an error shows the school key.

**Acceptance Scenarios**:

1. **Given** the teacher's active key is the school's OpenAI key and the school's access is on, **When** they send a chat message that asks only for a picture, **Then** a picture appears in that conversation from the ordinary send action.
2. **Given** that picture has appeared, **When** the teacher leaves and opens the same conversation again, **Then** the picture is still there.
3. **Given** the picture was made with the school key, **When** the teacher looks at the conversation, the page, and any error, **Then** the school key itself is not shown.

---

### User Story 2 - A school chat can make a real file (Priority: P1)

A teacher whose active key is the school's OpenAI key asks for a document, spreadsheet, or slides. The conversation offers a real file they can download and open. The file is not the chat text saved under a document name.

**Why this priority**: A handout or worksheet is a normal classroom request. A school key that can only write a paragraph does not finish that request.

**Independent Test**: Send "Write a one-page warm-up about frogs and put it in a document." Confirm a downloadable file appears, the file opens as a document with the warm-up in it, and the conversation does not offer the chat paragraph itself as the document.

**Acceptance Scenarios**:

1. **Given** the teacher's active key is the school's OpenAI key, **When** they ask for a document, **Then** they can download a real document from the conversation.
2. **Given** the file has been produced, **When** the teacher opens it, **Then** it is that kind of file and not a renamed copy of the chat text.
3. **Given** the teacher leaves and opens the same conversation again, **When** the conversation loads, **Then** the file can still be downloaded.

---

### User Story 3 - One message can still mix parts (Priority: P1)

A teacher sends one message that asks for more than one part. A school OpenAI key can return a written reply, a picture, a file, or any combination of those, the same as a personal OpenAI key. The written words can appear while a picture or file is still being made. A part that was not asked for is not added.

**Why this priority**: Teachers already send mixed requests on a personal key. A school key that handles only one part at a time would drop work the teacher asked for.

**Independent Test**: Send "Write two sentences about frogs, draw a frog, and put the sentences in a document." Confirm all three parts appear. Send "Draw a frog" and confirm no extra document appears.

**Acceptance Scenarios**:

1. **Given** the active key is the school's OpenAI key, **When** the teacher asks for a written reply and a picture, **Then** both appear, and the written words can show before the picture is finished.
2. **Given** the active key is the school's OpenAI key, **When** the teacher asks for a written reply and a file, **Then** both appear.
3. **Given** the active key is the school's OpenAI key, **When** the teacher asks for a picture and a file, **Then** both appear.
4. **Given** the teacher asked only for a picture, **When** the result arrives, **Then** no extra written reply or file is added.

---

### User Story 4 - Power and the quiet model note stay the same (Priority: P2)

The teacher's saved power level still decides the work. If a weaker level can make the picture or file, that request uses the weaker level, the teacher is not told, and the saved level stays where they set it. If only a stronger level can do it, the teacher sees the existing question about increasing the level, with no model name and no name of the destination level. Yes raises the saved level only as far as needed and finishes the whole request. No leaves the level unchanged and does not produce the blocked parts. When some parts can already be done, the teacher can continue without the blocked parts. Each finished part has the small quiet info control that names the model which made it.

**Why this priority**: School pictures and files must follow the same power rules teachers already rely on. A school key must not silently jump to a stronger level.

**Independent Test**: Set chat to a level that cannot make a picture while a stronger level can. Send a picture request and confirm the consent question appears, names no model, and No produces nothing. Repeat with Yes and confirm the picture appears and the saved level has moved only as far as needed. Then set a level where a weaker level can do the work, send again, and confirm there is no substitution message and the saved level is unchanged.

**Acceptance Scenarios**:

1. **Given** the chosen level cannot make the requested picture and a weaker level can, **When** the teacher sends it on the school OpenAI key, **Then** the picture is made, no substitution is announced, and the saved level is unchanged.
2. **Given** nothing at the chosen level or below can make the requested picture and a stronger level can, **When** the teacher sends it, **Then** the existing consent question appears, no picture has been made yet, and the question does not name a model or the destination level.
3. **Given** that question is showing, **When** the teacher chooses No, dismisses it, or presses Escape, **Then** the saved level is unchanged and the blocked picture or file is not produced.
4. **Given** that question is showing and another part of the same message can already be done, **When** the teacher continues without the blocked parts, **Then** only the parts that can be done are produced and the saved level is unchanged.
5. **Given** a picture or file has been produced, **When** the teacher hovers or focuses its info control, **Then** it names the model that made that part, and the name is not shown otherwise.

---

### User Story 5 - A key that cannot do the work says so (Priority: P2)

A school Grok key still cannot make a picture or a file. The teacher is told, in plain language, that pictures and files need an OpenAI key. The product does not switch them to another key. The school's repeated-failure flag does not change. A personal OpenAI chat is unchanged. The report-card tool and My Tools still return writing only.

**Why this priority**: Matching a personal OpenAI key must not imply that every school key can draw or make files. A refusal is not a failure of the school key.

**Independent Test**: With the school Grok key active, ask for a picture and confirm the plain explanation, no picture, and no change to the failure flag. With a personal OpenAI key active, ask for a picture and confirm it still works as before.

**Acceptance Scenarios**:

1. **Given** the active key is the school's Grok key, **When** the teacher asks for a picture or a file, **Then** they see that pictures and files need an OpenAI key, nothing is generated, and the failure flag is unchanged.
2. **Given** the school has an OpenAI key but the teacher has selected the school Grok key, **When** they ask for a picture, **Then** the product does not silently use the school OpenAI key.
3. **Given** the active key is a personal OpenAI key, **When** the teacher asks for a picture or a file, **Then** the result is produced the same way it is today.
4. **Given** the teacher is in the report-card tool or a My Tool, **When** they ask for a picture or a file, **Then** that tool still returns writing only and does not make a picture or a file.

---

### User Story 6 - A real school attempt counts toward the failure flag (Priority: P2)

When the school OpenAI key is actually asked to make a picture or a file and the provider fails, that failure counts like a failed school written run. Three such failures in a row show the school manager the existing flag, "The organizational key is failing." A later successful school run clears it. The flag never shows the key. Saying no to a power increase, or being told that the selected key cannot make pictures, does not count as a failure.

**Why this priority**: Once pictures and files spend the school key, a broken key must raise the same flag the manager already understands.

**Independent Test**: Cause two failed school picture attempts and confirm the flag is absent. Cause a third and confirm the flag appears and the key is not shown. Complete one later school picture and confirm the flag is gone.

**Acceptance Scenarios**:

1. **Given** the school OpenAI key fails one or two picture or file attempts in a row, **When** the school manager opens the school page, **Then** the failure flag is not showing.
2. **Given** the third failure in a row was a picture or file attempt, **When** the school manager opens the school page, **Then** the flag says the organizational key is failing and the key is not shown.
3. **Given** the flag is showing, **When** a later school picture, file, or written run succeeds, **Then** the flag clears.
4. **Given** the teacher declines a power increase or selected a key that cannot make pictures, **When** the school manager checks the flag, **Then** that event has not changed it.

### Edge Cases

- The school's access is paused, or the school has no OpenAI key. The school OpenAI choice is unavailable, the same as today. This feature does not create a picture path around that.
- One message asks for writing and a picture. The writing succeeds and the picture fails at the provider. The writing stays in the conversation, the picture is explained in plain language, and the failure counts toward the flag.
- The teacher says No to a stronger level, or dismisses that question. Nothing blocked is produced, the saved level stays, and the failure flag is unchanged. Parts that could already be done are produced only when the teacher chooses to continue without the blocked parts.
- The chat cannot tell what the teacher asked for. The result is a written reply, as it is today, and no picture or file is invented from a broken decision.
- A picture or file error must not include the school key, the teacher's personal key, or the text of the request.
- A usage review of the run can show who used chat, which provider was used, and how much allowance it consumed. It cannot show the request, the picture, or the file.
- Two teachers in the same school do not see each other's conversations.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A chat whose active key is the school's OpenAI key MUST be able to produce a picture from the ordinary send action when the teacher asks for one.
- **FR-002**: A chat whose active key is the school's OpenAI key MUST be able to produce a real downloadable file when the teacher asks for one. The file MUST be that kind of file, not chat text offered as a document.
- **FR-003**: One school OpenAI chat message MUST be able to produce a written reply, a picture, a file, or any combination of those, and MUST NOT add a part the teacher did not ask for.
- **FR-004**: Written words from a school OpenAI message MUST be able to appear before a picture or file from the same message is finished.
- **FR-005**: A picture or file produced with the school key MUST remain in that conversation when the teacher opens it again.
- **FR-006**: The school key MUST NOT reach the teacher's device, appear in the conversation, appear in an error, or appear in a usage review.
- **FR-007**: School picture and file requests MUST follow the existing power rules: use the chosen level when it can do the work, step down quietly when only a weaker level can, and ask before using a stronger level.
- **FR-008**: The consent question MUST NOT name a model or the destination level. Yes MUST set the saved level only as far as needed and then finish the whole request. No, dismiss, and Escape MUST leave the saved level unchanged and produce none of the blocked parts.
- **FR-009**: When some parts of a school OpenAI message can already be done and others need a stronger level, the teacher MUST be able to continue without the blocked parts.
- **FR-010**: Each finished picture, file, or written part MUST offer the quiet info control that names the model which produced that part, and MUST NOT show the model name otherwise.
- **FR-011**: A school Grok key MUST NOT make a picture or a file. The teacher MUST be told in plain language that pictures and files need an OpenAI key. The product MUST NOT switch to a different key for them.
- **FR-012**: A refusal because the selected key cannot make pictures or files, and a stop because the teacher did not consent to a stronger level, MUST NOT change the school's repeated-failure flag.
- **FR-013**: A provider failure while making a school picture or file MUST count toward the existing failure flag in the same way a failed school written run does. Three failures in a row MUST show "The organizational key is failing." A later successful school run MUST clear the flag. The flag MUST NOT show the key.
- **FR-014**: A personal OpenAI chat MUST keep its current picture and file behavior.
- **FR-015**: The report-card tool and My Tools MUST remain written-only. This feature MUST NOT make pictures or files there.
- **FR-016**: A usage review of a school picture or file run MUST identify the teacher, the chat, and the provider, and MUST NOT include the request text, the picture, or the file.

### Key Entities

- **School OpenAI key**: The school's shared key for written replies, pictures, and files in chat. Teachers can select it. They cannot see or copy it.
- **Chat result**: A written reply, a picture, a file, or a combination of those, kept in one teacher's conversation.
- **Power level**: The teacher's saved level for chat. A school picture or file uses it under the same consent rules as a personal request.
- **Failure flag**: The school manager's existing signal that the school key has failed three times in a row. Picture and file provider failures now count. Refusals and declined consent do not.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher with the school OpenAI key active can ask for a picture in one ordinary send and see that picture in the conversation. A search of the page, the conversation, and any error finds no school key.
- **SC-002**: A teacher with the school OpenAI key active can download a file from the conversation and open it as the kind of file they asked for. The file is not the chat text renamed as a document.
- **SC-003**: A message that asks for writing and a picture returns both, and the writing can appear before the picture is finished.
- **SC-004**: When the saved level cannot make a requested picture and a stronger level can, the teacher sees the existing consent question with no model name. Choosing No leaves the level unchanged and produces no picture.
- **SC-005**: A school Grok request for a picture shows a plain explanation, produces nothing, and leaves the failure flag unchanged.
- **SC-006**: After three failed school picture or file attempts in a row, the school manager sees the existing failure flag. One later successful school run clears it, and the key is not on that screen.
- **SC-007**: A usage review of a completed school picture or file identifies the teacher, the chat, and the provider, and cannot show the request, the picture, or the file.

## Assumptions

- Chat is the only place this feature adds pictures and files. The report-card tool and My Tools stay written-only.
- "The same way a personal OpenAI key does" means the same teacher-visible results and the same power-level consent. It does not mean the school key is copied to the teacher's device.
- A personal Grok key and a school Grok key still cannot make pictures or files. The explanation is that pictures and files need an OpenAI key.
- The school OpenAI path is available only when that key is saved, the school's access is on, and the teacher has selected it. A paused school or a missing school OpenAI key is unchanged.
- The product does not silently replace the teacher's selected key with a different one.
- An unclear chat decision still becomes a written reply and does not become a picture or a file.
- A provider failure counts toward the flag. A successful school written run, picture, or file resets that count. A refusal that never asks the provider does not change it.
- Pictures and files from a school chat are kept in the conversation the same way pictures and files from a personal chat are kept.
- This feature does not add billing, new classroom tools, a model re-sorter, or a way to share a My Tool.
