# Feature Specification: Build Custom Tools

**Feature Branch**: `002-build-custom-tools`

**Created**: 2026-11-15

**Status**: Draft

**Input**: User description: "Area 3 is where users house their own self-made tools. These tools call an assistant. The teacher talks about what they often use an assistant for, and the assistant spins up a form crafted to collect the details the teacher usually types. Submit joins those fields with hidden instructions and returns a response. For example, a teacher who makes jokes about computer science topics says \"I make jokes for students about our comp sci topic.\" The result is a tool called \"Comp Sci joke maker\" with one field, \"Topic.\" The button sends that topic inside broader hidden instructions: write a short, fun, understandable joke for year 10 students on that computer science topic, and do not assume knowledge beyond the topic. This specification records the area for later. It is not the next thing to build."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Describe a tool and keep it (Priority: P1)

A teacher opens the area where their own tools live. It starts empty. They describe a task they repeat, in ordinary language. A designing conversation turns that into a proposed tool: a plain name, the fields they would fill in each time, a plain button, and a short explanation of what comes back. Details that never change, such as the year group and the tone, stay in hidden instructions. Details that change each time, such as today's topic, become fields. The teacher accepts, and the tool is kept in their list.

**Why this priority**: The area has no ready-made tools. The first value is turning a repeated task into a form the teacher does not have to re-explain.

**Independent Test**: With an empty area, describe the computer-science joke task, accept the proposal, and confirm a kept tool named in plain language, with a Topic field, and no crafted instructions on screen.

**Acceptance Scenarios**:

1. **Given** a teacher has no custom tools, **When** they open the area, **Then** they see a plain invitation to describe a tool and no sample tools.
2. **Given** the teacher says they make jokes for students about the computer science topic, **When** the proposal appears, **Then** it offers a plain name such as "Comp Sci joke maker", one field labeled "Topic", a plain button, and a plain explanation that the result is a short joke for year 10 students.
3. **Given** that proposal is showing, **When** the teacher looks at it, **Then** the crafted instructions are not shown as text they must read or edit.
4. **Given** the teacher accepts the proposal, **When** they return later, **Then** "Comp Sci joke maker" is still in their list.
5. **Given** the teacher describes a task where both the topic and the year group change each time, **When** the proposal appears, **Then** it has a field for each of those changing details, and the year group is not frozen inside the hidden instructions.
6. **Given** a proposal is showing, **When** the teacher rejects it or leaves without accepting, **Then** no tool is added.

---

### User Story 2 - Use the form, not the instructions (Priority: P1)

The teacher opens a tool they kept. They see its name, its fields, and its button. They type only what changes, such as the topic, and press the button. The result is one written response that follows the hidden instructions. In the joke example, they type a topic and receive a short joke a year 10 student can understand, without being asked to write the surrounding request.

**Why this priority**: The form is useful only if a later visit is shorter than asking from scratch.

**Independent Test**: Open the kept joke tool, enter a topic, press the button, and confirm a short written joke comes back while the form still shows only the Topic field.

**Acceptance Scenarios**:

1. **Given** the joke tool is kept, **When** the teacher opens it, **Then** the screen shows the name, the Topic field, and the button, and does not show the crafted instructions.
2. **Given** the teacher enters a computer science topic, **When** they press the button, **Then** the result is one short written joke that a year 10 student can understand, and it does not assume knowledge beyond that topic.
3. **Given** a required field is empty, **When** the teacher presses the button, **Then** nothing is requested and the screen says, in plain language, which field is needed.
4. **Given** a result is showing, **When** the teacher leaves the tool and opens it again, **Then** the tool is still there and the previous result is not.

---

### User Story 3 - Change or remove a tool (Priority: P2)

The teacher can rename a tool, describe a change, or remove it. A change goes through the same kind of conversation and replaces the tool only after they accept the new proposal. Removal asks first, then takes the tool off their list.

**Why this priority**: A first draft of a tool will sometimes have the wrong field. Keeping a tool they cannot correct would make the area feel stuck.

**Independent Test**: Add a second field by describing the change and accepting it, then remove the tool and confirm a later visit does not show it.

**Acceptance Scenarios**:

1. **Given** the joke tool exists, **When** the teacher asks to add a year-group field and accepts the new proposal, **Then** the tool shows both fields and later uses both.
2. **Given** the teacher asks for a change, **When** they reject the new proposal, **Then** the kept tool stays as it was.
3. **Given** the teacher renames the tool, **When** they open their list, **Then** the new name is shown.
4. **Given** the teacher confirms removal, **When** they open the area again, **Then** that tool is gone and cannot be run.

---

### User Story 4 - The same power rules apply (Priority: P2)

Each kept tool remembers its own power level. A tool the teacher has never set uses Medium. The teacher still sees only Extreme, High, Medium, and Low. A written result that the chosen level cannot produce steps down quietly when a weaker level can. A stronger level is used only after the teacher agrees. The finished result names its model only through the quiet info control. The designing conversation is not shown as a result and does not change the tool's saved level.

**Why this priority**: A custom tool is still a teacher-facing tool. It must not introduce a model list or a quieter rule than chat and the report-card tool.

**Independent Test**: Leave a new custom tool on Medium, set a second custom tool to Low, leave both, and confirm each still shows its own level. Complete a written result and confirm the model name appears only on the quiet info control.

**Acceptance Scenarios**:

1. **Given** a custom tool has never had a level chosen, **When** the teacher opens it, **Then** Medium is selected and no model name is listed.
2. **Given** one custom tool is High and another is Low, **When** the teacher opens each later, **Then** each shows its own level.
3. **Given** the chosen level cannot write the result and a weaker level can, **When** the teacher runs the tool, **Then** the result completes, the teacher sees no substitution message, and the saved level is unchanged.
4. **Given** nothing at the chosen level or below can write the result, and a stronger level can, **When** the teacher runs the tool, **Then** they are asked before any stronger level is used, and no result appears until they agree.
5. **Given** a result has completed, **When** the teacher has not hovered or focused the info control, **Then** the model name is hidden. The designing conversation has no such control because it is not a result.

---

### User Story 5 - The tool stays private (Priority: P3)

A custom tool belongs to the teacher who kept it. Another teacher does not see it and cannot run it. A run can be counted as that teacher using that tool, including how much provider work it consumed. The count does not include what they typed, the crafted instructions, or the reply.

**Why this priority**: These tools contain the teacher's own classroom habits. The list is a private shelf, and the usage count must not become a copy of the lesson.

**Independent Test**: Keep a tool as one teacher, sign in as another teacher, and confirm the tool is absent. Complete a run and confirm a usage count exists for that teacher and that tool without the topic or the joke in it.

**Acceptance Scenarios**:

1. **Given** one teacher has kept a tool, **When** a different teacher opens the area, **Then** that tool is not listed and cannot be opened.
2. **Given** a teacher completes a run, **When** usage is reviewed, **Then** the review can show that teacher, that tool, and the provider work consumed, and it does not show the field text, the crafted instructions, or the reply.

---

### Edge Cases

- The teacher says only "make me a tool" or "hey." The conversation asks what they usually provide and what they want back. No tool is kept until that is clear.
- The teacher asks for a picture or a file. The conversation says, in plain language, that these tools return a written result, and it does not keep a picture tool or a file tool.
- The teacher describes two different repeated tasks in one conversation. The conversation settles one tool at a time and does not keep a tool they have not accepted.
- Two kept tools may have similar names. Both remain until the teacher renames or removes one.
- A required field is blank or only spaces. The run does not start, and the message names the field.
- The provider cannot complete the run. The tool stays kept, nothing is stored as a result, and the teacher sees a plain explanation.
- The teacher removes a tool by mistake. Removal asks first. After they confirm, the tool and its hidden instructions are gone.
- The crafted instructions must carry the task and the field values only. They must not contain a key, a password, or another secret.
- A very long field value is still sent as that field's value. If the provider cannot handle it, the teacher sees a plain failure and the tool remains.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Area 3 MUST be the place a teacher keeps tools they described themselves. It MUST NOT contain sample tools or tools the product invented for them.
- **FR-002**: A teacher MUST be able to start a tool by describing, in ordinary language, a task they repeatedly ask an assistant to do.
- **FR-003**: The designing conversation MUST propose a plain name, one or more labeled fields, a plain button label, and a plain explanation of the written result. Details that stay the same on every run MUST go in the hidden instructions. Details the teacher would change each run MUST become fields.
- **FR-004**: Before a tool is kept, the teacher MUST see that name, those fields, that button label, and that plain explanation. The crafted instructions MUST NOT be shown as text the teacher has to read or edit.
- **FR-005**: A tool MUST be kept only after the teacher accepts the proposal. Leaving or rejecting the proposal MUST NOT add a tool.
- **FR-006**: When the description does not make clear what the teacher usually provides, or what they want back, the conversation MUST ask. It MUST NOT keep a tool from a greeting or a vague request.
- **FR-007**: A kept tool MUST remain in that teacher's list on later visits until they remove it.
- **FR-008**: Opening a kept tool MUST show its name, its fields, and its button, and MUST NOT show the crafted instructions.
- **FR-009**: Running a tool MUST send the field values together with the crafted instructions and MUST return one written result. The teacher MUST NOT write those instructions.
- **FR-010**: For a teacher who says they make jokes for students about a computer science topic, the kept tool MUST be usable by entering only the topic, and the result MUST be a short, fun joke that a year 10 student can understand without knowledge beyond that topic.
- **FR-011**: An empty required field MUST NOT start a run. The teacher MUST be told, in plain language, which field is needed.
- **FR-012**: A teacher MUST be able to rename a kept tool, change it by accepting a new proposal, or remove it after a confirmation. A rejected change MUST leave the kept tool as it was.
- **FR-013**: Each kept tool MUST remember its own power level. The default for a tool they have not set MUST be Medium. The teacher MUST see only Extreme, High, Medium, and Low. Quiet step-down, consent before a stronger level, and the quiet info control on a completed result MUST match the existing teacher-facing tools. The designing conversation MUST NOT appear as a result and MUST NOT change the tool's saved level.
- **FR-014**: Designing a tool and running a tool MUST use the teacher's own provider access, the same kind already used for chat and the report-card tool. That access MUST NOT be sent to the Teatime service.
- **FR-015**: A result MUST be shown and MUST NOT be stored. Leaving the tool MUST clear the result. The kept tool, including its fields and hidden instructions, MUST remain until the teacher removes it.
- **FR-016**: A completed run MUST be countable as that teacher using that custom tool, including how much provider work the run consumed. That record MUST NOT contain the field text, the crafted instructions, or the reply.
- **FR-017**: A custom tool MUST be visible and runnable only by the teacher who kept it.
- **FR-018**: The feature MUST NOT keep a tool whose result is a picture or a file, MUST NOT share a tool with another teacher, and MUST NOT offer the crafted instructions as raw text to edit.
- **FR-019**: When the teacher asks for a picture or a file, the conversation MUST say in plain language that these tools return a written result, and MUST NOT keep that request as a tool.
- **FR-020**: This specification records the area for a later build. It MUST NOT be treated as the next feature ahead of the admin dashboard.

### Key Entities

- **Custom tool**: A named form one teacher kept. It has a plain button, a power level, and hidden instructions. It belongs only to that teacher.
- **Tool field**: One labeled input on a custom tool. It collects a detail that changes from run to run. A field is required or optional.
- **Crafted instructions**: The hidden wording that wraps the field values on a run. The teacher accepts the tool from a plain explanation and does not edit this wording directly.
- **Tool proposal**: The name, fields, button, and plain explanation shown before a tool is kept or updated. It is not a kept tool until the teacher accepts it.
- **Tool result**: The one written response from a run. It is shown, then discarded when the teacher leaves. It is not a saved piece of student work.
- **Tool usage count**: A record that a teacher used a custom tool and how much provider work that run consumed. It does not contain the field text, the crafted instructions, or the reply.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher with an empty area can accept a kept joke tool from the computer-science description in one conversation, without typing the crafted instructions.
- **SC-002**: Using that tool requires only the topic. The result is one short written joke a year 10 student can understand, and the crafted instructions stay off the form.
- **SC-003**: A greeting or a request that only says "make me a tool" adds nothing to the list.
- **SC-004**: After a teacher leaves and comes back, every tool they accepted is still listed, and no earlier result is still on screen.
- **SC-005**: A second teacher sees none of the first teacher's custom tools.
- **SC-006**: A new custom tool shows Medium. Setting one custom tool to Low leaves every other tool's level unchanged.
- **SC-007**: A completed result hides the model name until the teacher hovers or focuses the info control. A run that needs a stronger level produces nothing until the teacher agrees.
- **SC-008**: Removing a tool, after confirmation, leaves it absent on the next visit.
- **SC-009**: A usage review of a completed run can identify the teacher and the custom tool, and cannot show the topic, the crafted instructions, or the joke.

## Assumptions

- This area is specified now so the later build has a brief. The next feature to build remains the admin dashboard. School sharing, picture tools, and file tools are later still.
- A custom tool returns one written result. Chat remains the place for a picture or a file.
- The teacher changes a tool by talking, not by editing the crafted instructions. The proposal explains the tool in plain language before they accept it.
- Stable details from the description, such as "year 10" and "do not assume knowledge beyond the topic," belong in the hidden instructions. Changing details become fields.
- The product does not ship example tools, including the joke tool. That tool appears only after the teacher describes it and accepts it.
- Results stay ephemeral, matching the rule that student work is kept only when a teacher explicitly saves it. This feature does not add that save action.
- Each custom tool has its own remembered power level, with Medium as the default. The designing conversation uses the lightest level, is not shown, and does not change the saved level.
- A custom tool runs with the teacher's own provider access. How a school key will later reach a tool is outside this specification.
- Usage counts follow the existing rule: who used which tool, which provider, and token counts, with no prompt or output text.
- Plain-language copy is required. A teacher is not asked to understand model names, prompt writing, or why a weaker level was used.
