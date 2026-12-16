# Feature Specification: Choose Power Level

**Feature Branch**: `001-choose-power-level`

**Created**: 2026-11-15

**Status**: Draft

**Input**: User description: "The selection of models should not list all available models, since users will not understand what that means or which are best and worst. We will hard-code a range Extreme, High, Medium, Low and pre-categorize those models within that scope. The UI should have a toggleable selector that allows them to change between those four modes, which effectively selects a model within that range (or below) as available and as it contains the required capabilities. If a user selects Medium and requests a file, but no Medium model can do it and a Low model can, default to Low for that one request with no notification. The priority is that it just works, while staying clean and clear. The selected level stays saved on the tool, so one tool can be High and another Low, and the teacher does not reselect. If the teacher has never selected, default to Medium. Categorization is hard-coded for now, but the schema must be editable because an admin-side assistant will later re-organize models by power. Users never see the specific models, just the power levels."

## Clarifications

### Session 2026-11-15

- Q: If a teacher sends one chat message that asks for more than one kind of result, what should that message produce? → A: An orchestrator between the message and the models makes sure every requested part is answered. One message may produce a reply, a picture, a file, or any combination of those.
- Q: If a chat message asks for several parts and one of those parts cannot be done at the chosen power level or below, what should the teacher get? → A: A modal asks whether to increase the power level. Yes increases it and completes the request. No leaves the level unchanged and stops. When other parts can already be done, a third choice continues without the blocked parts.
- Q: If the orchestrator cannot return a usable decision, what should the teacher see? → A: If the orchestrator does not understand the request, use a written reply. If the decision fails the fixed form, ask again up to 3 times, then use a written reply.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose a power level (Priority: P1)

A teacher opens a tool and sees four choices: Extreme, High, Medium, and Low. They do not see the names of individual models. A tool they have never set uses Medium. The next request on that tool uses the chosen level when a model at that level can do the kind of work they asked for.

**Why this priority**: Teachers cannot judge a long list of model names. A small, stable set of power levels is the whole point of the feature.

**Independent Test**: Open a tool that can make a request, confirm the only choices are the four levels, leave it on Medium, and complete a request that Medium can do. Then switch to High and complete another request that High can do.

**Acceptance Scenarios**:

1. **Given** a teacher opens a tool they have never set, **When** the tool is ready, **Then** Medium is selected and no model name is shown.
2. **Given** the tool is on Medium and Medium can do the requested work, **When** the teacher sends the request, **Then** the work is done at Medium.
3. **Given** the teacher switches the tool from Medium to High, **When** they send the next request and High can do it, **Then** the work is done at High.

---

### User Story 2 - Each tool remembers its level (Priority: P2)

A teacher can leave one tool on High and another on Low. Leaving and coming back does not ask them to choose again. Each tool shows the level they last set for that tool.

**Why this priority**: Re-choosing on every visit would make the control feel like extra work. The choice only helps if it stays put.

**Independent Test**: Set the report-card tool to Low and the chat tool to High, leave both, open them again, and confirm each still shows its own level.

**Acceptance Scenarios**:

1. **Given** the teacher set one tool to High and another to Low, **When** they open each tool again later, **Then** each tool shows the level they set for it.
2. **Given** the teacher changes only one tool, **When** they open a different tool, **Then** the other tool's saved level is unchanged.

---

### User Story 3 - A lower level fills in quietly (Priority: P3)

The teacher asks for a kind of work the chosen level cannot do. A lower level can. That one request uses the lower level, the teacher is not told, and the tool stays on the level they chose. If nothing at the chosen level or below can do the work, the teacher is asked before any stronger level is used.

**Why this priority**: The request should go through whenever a suitable weaker model exists. The teacher should not have to understand why.

**Independent Test**: Set a tool to Medium, ask for a kind of work Medium cannot do and Low can, and confirm the work completes with no substitution message and the tool still shows Medium. Then ask for a kind of work that nothing at Medium or below can do, and confirm the teacher is asked before a stronger level is used and no model is named.

**Acceptance Scenarios**:

1. **Given** the tool is on Medium, Medium cannot do the requested kind of work, and Low can, **When** the teacher sends the request, **Then** the work completes, the teacher sees no message about a substitution, and the tool still shows Medium.
2. **Given** the tool is on Low and only a stronger level can do the requested kind of work, **When** the teacher sends the request, **Then** a modal asks whether to increase the level, no result has been produced, and the saved level is still Low.
3. **Given** the chosen level can do the work, **When** the teacher sends the request, **Then** the product does not step down to a weaker level.

---

### User Story 4 - One chat message covers every part (Priority: P1)

A teacher types one message into chat and sends it. They do not choose a separate picture action or file action. An orchestrator reads the message, decides which parts were asked for, and the tool completes each of those parts. A message that asks only for a picture produces a picture. A message that asks for a written reply and a document produces both. A message that asks for a picture and a file produces both.

**Why this priority**: Separate picture and file buttons make the teacher classify the work before they have said what they want. The message should be enough, and no requested part should be dropped.

**Independent Test**: Send "make a picture of a cat" and confirm a picture comes back from the normal send action. Send "write a two-sentence warm-up and put it in a document" and confirm both the written reply and a real file come back. Send "make a picture of a cat and a one-page handout" and confirm both a picture and a real file come back.

**Acceptance Scenarios**:

1. **Given** chat is ready, **When** the teacher sends a message that asks only for a picture, **Then** the tool produces a picture from that send, with no separate picture action.
2. **Given** chat is ready, **When** the teacher sends a message that asks for a written reply and a file, **Then** both parts are produced.
3. **Given** chat is ready, **When** the teacher sends a message that asks for a picture and a file, **Then** both parts are produced.
4. **Given** the report-card tool, **When** the teacher asks for a comment, **Then** the tool writes the comment and does not turn that request into a picture or a file.
5. **Given** the orchestrator returns a usable decision that the request is unclear, **When** the teacher sends a chat message, **Then** the tool produces a written reply and does not ask the orchestrator again.
6. **Given** the orchestrator's decision does not match the fixed form, **When** the teacher sends a chat message, **Then** the tool asks again up to 3 times in total and then produces a written reply.

---

### User Story 5 - Ask before using a stronger level (Priority: P1)

A requested part cannot be done at the chosen level or at any lower level. A stronger level can. Before anything is generated, one modal says that kind of work is not available at the selected power level and asks whether to increase the level. Yes raises the tool's saved level to the weakest level that can do the blocked parts, then completes every requested part. No leaves the level unchanged and produces nothing. When at least one other part can already be done, the modal also offers "No, but continue request without those parts".

**Why this priority**: A quiet step up would spend a stronger model without the teacher deciding. Stopping the whole message would also throw away the parts that were already possible.

**Independent Test**: Set chat to Medium and send "make a picture of a cat" when Medium and below cannot make a picture and High can. Confirm the modal appears before any picture, choose No, and confirm Medium is unchanged and nothing is produced. Send a message that asks for a short reply and a picture, choose "No, but continue request without those parts", and confirm only the reply appears and Medium is unchanged. Repeat the picture request, choose Yes, and confirm the saved level is now the weakest level that can make a picture and the picture is produced.

**Acceptance Scenarios**:

1. **Given** chat is on Medium, a message asks only for a picture, Medium and below cannot make a picture, and a stronger level can, **When** the teacher sends it, **Then** one modal asks to increase the level, no picture has been produced, and the saved level is still Medium.
2. **Given** that modal is open, **When** the teacher chooses Yes, **Then** the saved level becomes the weakest level that can make the picture, the selector shows that level, and the picture is produced.
3. **Given** that modal is open, **When** the teacher chooses No, **Then** the saved level stays Medium and nothing is produced.
4. **Given** a message asks for a written reply and a picture, the reply can be done at Medium or below, and the picture cannot, **When** the teacher sends it, **Then** the same modal also offers "No, but continue request without those parts".
5. **Given** that third choice is offered, **When** the teacher chooses it, **Then** the reply is produced, the picture is not, and the saved level stays Medium.
6. **Given** no power level can make a picture, **When** the teacher asks only for a picture, **Then** the product does not offer to increase the level, and it explains that in plain language without naming a model.

### Edge Cases

- A request that is already running keeps the level it started with. A change applies to the next request.
- When several models in the chosen level can do the work, one is used and the teacher is not asked to pick among them.
- When the teacher has no usable models at all, the tool still does not show a model list. The teacher gets the existing plain explanation that the tool cannot run the request.
- A new tool starts on Medium even if the teacher has already set other tools.
- Reply, picture, and file on the chat tool all use that tool's one saved level. A step-down applies only to the part whose kind of work the chosen level cannot do.
- If High cannot do the work and both Medium and Low can, the request uses Medium. Low is used only when no stronger allowed level can.
- Chat has one send action. The teacher does not choose a picture action or a file action before sending.
- The orchestrator decides the parts before the work runs. It uses Low, on the same personal-key path as the rest of the tool. It must answer with a fixed set of parts the product can act on: a reply, a picture, a file, or any combination, each with the instruction for that part. The fixed form includes a written-reply outcome for a request the orchestrator cannot sort out. That outcome is used once and is not retried.
- A decision that does not match the fixed form is requested again, up to 3 attempts in total. The teacher is not told about those attempts. After the third failure, the message becomes a written reply. The product does not invent a picture or a file from a broken decision.
- Each part is then run from its own instruction, with the capability that part needs. The orchestrator does not appear as its own response.
- The report-card tool does not use the orchestrator. It stays a written comment.
- A part that can be done at a lower level still steps down quietly. The modal appears only when the part cannot be done at the selected level or at any lower level.
- The modal appears after the orchestrator has decided the parts and before any visible part is produced. One modal covers every blocked part in that message.
- The modal body follows "It looks like you're requesting [kind of work], but this is not available at the selected power level. Should we increase the level?" The kind of work is image generation, file generation, a written reply, or those names joined when more than one part is blocked. The modal does not name a model or the destination level.
- Yes sets that tool's saved level to the weakest level that can do every blocked part, then runs every requested part at that new level.
- No leaves the saved level unchanged and produces nothing. "No, but continue request without those parts" is shown only when at least one requested part can already be done. That choice leaves the saved level unchanged and produces only those parts.
- When no level at all can do a blocked part, the modal does not offer Yes. If other parts of the message can be done, the teacher can continue without the impossible parts. If nothing can be done, the product stops in plain language and does not name a model.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every teacher-facing tool that sends a request MUST offer exactly four power choices, labeled Extreme, High, Medium, and Low.
- **FR-002**: A teacher MUST NOT see individual model names anywhere on a tool.
- **FR-003**: A tool the teacher has never set MUST start on Medium.
- **FR-004**: The teacher MUST be able to change the power level in one action, and the new level MUST apply to the next request on that tool.
- **FR-005**: The product MUST remember one power level per teacher per tool, and MUST show that level again on a later visit.
- **FR-006**: Extreme is the strongest level, then High, then Medium, then Low. A request MUST use the selected level when a model at that level can do the requested kind of work.
- **FR-007**: When no model at the selected level can do the requested kind of work, and at least one lower level can, that single request MUST use the strongest of those lower levels.
- **FR-008**: A step-down MUST NOT change the tool's saved level and MUST NOT add a message that a different level was used.
- **FR-009**: The product MUST NOT use a level stronger than the one the teacher selected unless the teacher chooses Yes on the increase modal. Yes MUST set that tool's saved level to the weakest level that can do every blocked part, and the request MUST then use that level.
- **FR-010**: When a requested part cannot be done at the selected level or below, and a stronger level can, the product MUST show one modal before producing any part. The body MUST be "It looks like you're requesting [kind of work], but this is not available at the selected power level. Should we increase the level?" The kind of work MUST be named in plain language, and the modal MUST NOT name a model. The choices MUST be Yes and No. Yes MUST increase the saved level and complete every requested part. No MUST leave the saved level unchanged and produce nothing. When at least one requested part can be done at the selected level or below, the modal MUST also offer "No, but continue request without those parts", which leaves the saved level unchanged and produces only the parts that can be done.
- **FR-011**: Each model the product is willing to use MUST be assigned to exactly one of the four levels.
- **FR-012**: The assignment of models to levels MUST be changeable later without changing the four choices a teacher sees.
- **FR-013**: This feature MUST NOT add the later admin job that re-sorts models by power on a schedule.
- **FR-014**: Each completed response MUST name the model that produced it only through a small info control that stays hidden until the teacher hovers or focuses it.
- **FR-015**: Chat MUST offer one send action. It MUST NOT ask the teacher to choose a picture action or a file action before sending.
- **FR-016**: After a chat message is sent, an orchestrator MUST decide every part that message asked for. A part is a written reply, a picture, or a real file. One message MAY include any combination of those parts.
- **FR-017**: The orchestrator MUST run at Low on the same personal-key path the tool already uses. It MUST return a fixed set of parts the product can act on, with one instruction per part. That set MUST include a written reply for a request the orchestrator cannot sort out. The product MUST NOT turn a broken or unclear decision into a picture or a file.
- **FR-022**: A usable decision that the request is unclear MUST produce a written reply and MUST NOT be retried. A decision that does not match the fixed form MUST be requested again, up to 3 attempts in total. The teacher MUST NOT be told about those attempts. After the third failure, the message MUST be produced as a written reply at the chat tool's saved power level.
- **FR-018**: Each requested part MUST then run at the chat tool's saved power level, using the capability that part needs. A part that cannot be done at that level MUST follow the step-down in FR-007 and FR-008, or the increase modal in FR-009, FR-010, and FR-021.
- **FR-019**: The report-card tool MUST NOT use the orchestrator. It remains a written comment.
- **FR-020**: Each visible part of a completed chat message MUST carry its own quiet info control naming the model that produced that part. The orchestrator MUST NOT be presented as a response.
- **FR-021**: When no power level can do a blocked part, the product MUST NOT offer to increase the level. If other parts of that message can be done, the teacher MUST be able to continue without the impossible parts. If nothing can be done, the product MUST stop in plain language without naming a model.

### Key Entities

- **Power level**: One of Extreme, High, Medium, or Low. Extreme is strongest and Low is lightest.
- **Tool power choice**: The level one teacher last chose for one tool. It is independent of their choice on every other tool.
- **Model power assignment**: The hidden placement of each usable model into exactly one power level, together with the kinds of work that model can do. Teachers never see it.
- **Orchestrator decision**: The fixed list of parts one chat message asked for, and the instruction for each part. The teacher never sees this list as a choice of models.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher can change a tool's power level in under 10 seconds without reading a model name.
- **SC-002**: On every teacher-facing tool that sends a request, the only model-related choices are Extreme, High, Medium, and Low.
- **SC-003**: A tool opened before the teacher has chosen a level shows Medium.
- **SC-004**: After a teacher sets one tool to High and another to Low, a later visit shows those same choices without asking again.
- **SC-005**: When the chosen level cannot do the requested work and a lower level can, the request completes and the teacher sees no substitution message.
- **SC-006**: When the chosen level and every lower level cannot do a requested part, and a stronger level can, the teacher sees one modal before any result. The saved level changes only after Yes. No model name is shown.
- **SC-010**: Choosing "No, but continue request without those parts" produces only the parts that were already possible at the selected level or below, and the saved level stays unchanged.
- **SC-007**: On a completed response, the model name stays hidden until the teacher hovers or focuses the info control, and that control names the model that produced the response.
- **SC-008**: When every requested part of a chat message can be done at the chosen level or below, that message produces all of those parts from one send action.
- **SC-009**: "Make a picture of a cat" produces a picture. A plain question produces a written reply. A request for a document produces a real file. A message that asks for more than one of those produces each one it asked for.
- **SC-011**: An unclear but usable orchestrator decision produces a written reply on the first attempt. A decision that breaks the fixed form is attempted at most 3 times and then produces a written reply, with no message about the attempts.

## Assumptions

- Chat is one tool. A reply, a picture, and a file on that tool share its saved level. They are parts the orchestrator can request from one message, not actions the teacher picks. The report-card tool is a separate tool and is not routed by the orchestrator. Each future packaged tool gets its own remembered level.
- The orchestrator decides the parts before the work runs, then each part is run. It does not review a finished result and send it back. It runs at Low on the teacher's own key path. The model that produced a visible part is the one named by that part's info control.
- An unclear request and a decision that still fails the fixed form after 3 attempts both become a written reply. Those fallbacks follow the same power level, quiet step-down, and consent-to-increase rules as any other written reply.
- Separate conversations and separate chatbots do not keep their own power levels.
- The product prefers the selected level. It steps down quietly when a lower level can do the part. It steps up only after the teacher chooses Yes, and that choice becomes the tool's saved level. No leaves the level unchanged and produces nothing. The third modal choice is the only way to continue without the blocked parts.
- When several models in the chosen level can do the work, the product picks one. The teacher is not offered that choice.
- A request already underway is not restarted when the teacher changes the level.
- The product ships with a prepared assignment of models to the four levels. Revising that assignment is in scope only as data that can be changed. The scheduled admin assistant that re-sorts models is a later feature.
- A step-down is not announced. The teacher can still see which model produced a response by hovering or focusing the small info control on that response. A request still has to be done by a model that can do that kind of work, and a requested file still has to be a real file.
- Connecting a provider key is unchanged. This feature does not decide how a teacher adds or replaces a key.
- The four labels stand alone. The screen does not add a ranking explanation or a list of example models.
