# Feature Specification: Admin Dashboard

**Feature Branch**: `003-admin-dashboard`

**Created**: 2026-11-15

**Status**: Draft

**Input**: User description: "Draft the Teatime admin dashboard from the decisions on the call. The admin dashboard shows a full list of users with their different privileges. Every tool shows a key choice, and that choice is one shared setting: switch to personal and every tool follows, switch back to the organizational key and every tool follows. The school manager dashboard flags an organizational key that fails repeatedly. Keep an audit trail of admin and school-manager actions: role assignments, organization memberships, key rotations, tool assignments to sets of teachers, and privilege changes. The trail is metadata only, timestamps and which account touched what. API keys are never visible to the Teatime admin. When a Teatime admin assigns an organizational custom tool, the set of teachers is not only whole-school membership. A subject or a grade inside one school must remain possible. Build Custom Tools is already specified and is not built in this feature."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See users and their privileges (Priority: P1)

A Teatime admin opens the admin dashboard and sees every account. Each row shows who the person is, their privilege, and their school if they have one. The privileges are Teacher, School manager, and Teatime admin. The admin can change an account's privilege. No screen on this dashboard shows an API key, a password, or a vault secret.

**Why this priority**: The dashboard exists so a person at Teatime can see who has which privilege and change it without ever handling a key.

**Independent Test**: Sign in as a Teatime admin, open the dashboard, confirm every test account is listed with its privilege, change one teacher to school manager, and confirm no key is shown before or after the change.

**Acceptance Scenarios**:

1. **Given** a Teatime admin opens the dashboard, **When** the list loads, **Then** every account is listed with a recognizable identity, one privilege, and a school when the account has one.
2. **Given** the list is showing, **When** the admin looks through it, **Then** no API key, password, or other secret is visible or available to copy.
3. **Given** an account is a Teacher, **When** the admin sets it to School manager, **Then** the list shows School manager and the change is recorded.
4. **Given** a teacher or a school manager opens the product, **When** they are not a Teatime admin, **Then** they do not see the full list of every account.

---

### User Story 2 - One key choice for every tool (Priority: P1)

A teacher who belongs to a school can choose the organizational key or their own personal key. The choice appears on every tool, and it is one setting for the whole account. Switching to personal makes every tool use the personal key. Switching back makes every tool use the organizational key. A teacher who does not belong to a school, or whose school has no usable organizational key, can use a personal key and is not offered a broken organizational choice.

**Why this priority**: Teachers should not set the key separately on chat, the report-card tool, and each later tool. One switch has to carry the whole account.

**Independent Test**: On chat, switch from organizational to personal, then open the report-card tool and confirm it is already on personal. Switch back on the report-card tool and confirm chat is on organizational too.

**Acceptance Scenarios**:

1. **Given** a teacher in a school has both a personal key and a usable organizational key, **When** they switch to personal on any tool, **Then** every tool uses the personal key.
2. **Given** every tool is using the personal key, **When** they switch to organizational on any tool, **Then** every tool uses the organizational key.
3. **Given** the teacher has never chosen, **When** they belong to a school with a usable organizational key, **Then** the shared choice starts on organizational.
4. **Given** the teacher has no school, or the organizational key is not usable, **When** they open a tool, **Then** the organizational choice is unavailable and a personal key can still be used.
5. **Given** the teacher switches to personal and has no personal key, **When** they try to run a tool, **Then** the product tells them in plain language that a personal key is needed, and it does not send the organizational key to their device.

---

### User Story 3 - Flag a failing organizational key (Priority: P1)

A school manager has a dashboard for their own school. When the organizational key fails three times in a row, that dashboard shows a plain flag that the organizational key is failing. One failure does not raise the flag. A later success clears it. The flag does not show the key. Teachers can still switch the shared choice to personal while the flag is up.

**Why this priority**: A shared key that keeps failing should be visible to the person who can replace it, without becoming a puzzle for every teacher.

**Independent Test**: Cause two organizational failures and confirm the flag is absent. Cause a third in a row and confirm the school manager sees the flag and still cannot see the key. Record one success and confirm the flag is gone.

**Acceptance Scenarios**:

1. **Given** the organizational key has failed once or twice in a row, **When** the school manager opens their dashboard, **Then** the repeated-failure flag is not showing.
2. **Given** the organizational key has failed three times in a row, **When** the school manager opens their dashboard, **Then** a plain flag says the organizational key is failing, and the key itself is not shown.
3. **Given** the flag is showing, **When** a later organizational run succeeds, **Then** the flag clears.
4. **Given** the flag is showing, **When** a teacher switches the shared choice to personal, **Then** their tools use the personal key and the manager's flag stays until an organizational run succeeds.
5. **Given** a school manager from another school, **When** they open their dashboard, **Then** they do not see this school's flag or its teachers.

---

### User Story 4 - Audit admin and manager actions (Priority: P2)

The product keeps a record of actions taken by a Teatime admin or a school manager. The actions are: assigning a role, changing organization membership, rotating a key, assigning a tool to a set of teachers, and changing an account's privilege. Each record says when it happened, which account did it, and what was touched. It does not contain an API key, a password, a prompt, or a reply. Later changes do not erase earlier records.

**Why this priority**: Privilege and membership changes have to be reconstructable after the fact, and that history must not become a copy of anyone's key or classroom work.

**Independent Test**: Change a privilege, add a teacher to a school, rotate a key, and assign a tool. Then read the trail and confirm each action has a time, an actor, and a target, and that no record contains a key or the text of a teacher's request.

**Acceptance Scenarios**:

1. **Given** an admin changes a privilege, **When** the trail is read, **Then** it shows the time, the admin's account, the account that changed, and the privilege before and after.
2. **Given** a school manager adds or removes a teacher in their school, **When** the trail is read, **Then** it shows the time, the manager, and the membership change.
3. **Given** a school manager rotates the organizational key, **When** the trail is read, **Then** it shows that a rotation happened, who did it, and when. The old key and the new key are absent.
4. **Given** an admin assigns a tool to a set of teachers, **When** the trail is read, **Then** it shows the tool, the set, the admin, and the time.
5. **Given** any of these records exist, **When** a later action is recorded, **Then** the earlier record remains.

---

### User Story 5 - Assign a tool inside one school (Priority: P2)

A Teatime admin can assign an organizational custom tool to a set of teachers in one school. The set can be the whole school, or it can be narrower: one subject, one grade, or a subject within a grade. Teachers in that set can open the tool. Teachers in the same school who are outside the set cannot. A private tool that a teacher kept for themselves is not assigned this way.

**Why this priority**: A school tool is not always for every teacher in the building. Science and grade 7 have to be expressible without a second product.

**Independent Test**: Assign one organizational tool to grade 7 science at a school that also has grade 8 science and grade 7 history. Confirm only the grade 7 science teachers receive it.

**Acceptance Scenarios**:

1. **Given** an organizational tool and a school, **When** the admin assigns it to the whole school, **Then** every teacher in that school can open it and teachers in other schools cannot.
2. **Given** the same school has several subjects and grades, **When** the admin assigns the tool to one subject, or one grade, or one subject in one grade, **Then** only teachers in that set can open it.
3. **Given** a teacher kept a private tool of their own, **When** the admin views tools they can assign, **Then** that private tool is not in the list.
4. **Given** no organizational tool exists yet, **When** the admin opens assignment, **Then** the list is empty and the product does not invent a tool.

---

### Edge Cases

- A Teatime admin tries to view, copy, or recover any API key. The product does not provide it. Rotation and replacement are recorded without the key material.
- A school manager replaces the organizational key. After it is saved, neither the manager nor the admin can read it back. A later rotation writes a new audit record and does not reveal the previous key.
- The shared key choice is changed while a tool is already running. The run already underway finishes on the choice it started with. The next run uses the new choice.
- A teacher belongs to one school. This feature does not give one teacher two schools.
- The organizational key is present but the school's subscription is not active. Organizational mode is unavailable, the same as when the key itself is missing.
- Failures of a personal key do not raise the school's organizational-key flag.
- The third failure raises the flag. A success on the next organizational run clears it, even if older failures remain in the past.
- Two school managers of the same school see the same flag and the same membership list.
- An admin assigns a tool to a subject or grade that has no teachers yet. The assignment is kept. Teachers who later join that set receive the tool. Teachers outside the set do not.
- Removing a teacher from a set, or narrowing the set, takes the tool off their list and leaves the audit record in place.
- A teacher who is not a school manager or a Teatime admin cannot change another account's privilege, membership, or tool assignment.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A Teatime admin MUST be able to open one dashboard that lists every account. Each account MUST show a recognizable identity, exactly one privilege, and its school when it has one.
- **FR-002**: The privileges in this feature MUST be Teacher, School manager, and Teatime admin. A Teatime admin MUST be able to change an account's privilege. A teacher MUST NOT see the full account list.
- **FR-003**: A school manager MUST be able to manage membership and teacher sets for their own school only. A school manager MUST NOT see another school's accounts, flag, or tools.
- **FR-004**: The admin dashboard, the school manager dashboard, and every tool screen MUST NOT show an API key, a password, or a vault secret. A Teatime admin MUST NOT be able to view or recover a personal key or an organizational key.
- **FR-005**: Every tool MUST use the same saved key choice. An option is one provider and one source, labeled like "OpenAI (personal)" or "OpenAI ({school name})". A teacher with no school MUST NOT see a school option. A school MAY save a separate key for each provider, and only a saved key at an active school is an option. The choice control MUST be omitted when fewer than two options can be used for that tool.
- **FR-006**: Switching the choice on any tool MUST change the saved choice for every tool. A teacher who has not chosen uses a personal key when they have one.
- **FR-007**: Organizational mode MUST be unavailable when the teacher has no school, when the school has no organizational key, or when the school's subscription is not active. Personal use MUST remain available when the teacher has a personal key.
- **FR-008**: Choosing personal when no personal key is saved MUST NOT run the tool and MUST explain, in plain language, that a personal key is needed. The organizational key MUST NOT be sent to the teacher's device in either mode.
- **FR-009**: The school manager dashboard MUST show a plain flag after the organizational key has failed three times in a row, and MUST NOT show that flag after only one or two failures. A later successful organizational run MUST clear the flag. Personal-key failures MUST NOT raise it.
- **FR-010**: While the flag is showing, a teacher MUST still be able to switch the shared choice to personal. The flag MUST remain until an organizational run succeeds.
- **FR-011**: The product MUST keep an audit record for each of these actions by a Teatime admin or a school manager: role assignment, organization membership change, key rotation, tool assignment to a set of teachers, and privilege change.
- **FR-012**: Each audit record MUST include the time, the account that acted, and what was touched, including the before and after when a privilege or a membership changes. It MUST NOT include an API key, a password, a prompt, a field value, or a reply. A later action MUST NOT erase an earlier record.
- **FR-013**: A school manager MUST be able to rotate the organizational key for their school. After the key is saved, it MUST NOT be displayed again. The audit record MUST show that a rotation happened, who did it, and when, and MUST omit both key values.
- **FR-014**: A Teatime admin MUST be able to assign an organizational custom tool to a set of teachers in one school. The set MUST be expressible as the whole school, one subject, one grade, or one subject within one grade.
- **FR-015**: Only teachers in the assigned set MUST receive that tool. Teachers elsewhere in the same school, and teachers in other schools, MUST NOT receive it. An assignment to an empty set MUST be kept and MUST apply when teachers later fall into that set.
- **FR-016**: A private custom tool kept by one teacher MUST NOT be assignable from this dashboard. This feature MUST NOT build the custom-tool designer. When no organizational tool exists, assignment MUST show an empty list and MUST NOT invent a tool.
- **FR-017**: This feature MUST NOT add the scheduled job that re-sorts models, and MUST NOT add payment checkout. Editing the hidden model-to-level map remains a later admin slice.

### Key Entities

- **Account**: A person who can sign in. They have one privilege: Teacher, School manager, or Teatime admin.
- **School**: One organization a teacher or school manager belongs to. A teacher belongs to at most one school in this feature.
- **Privilege**: What the account is allowed to open. Teacher uses tools. School manager also manages that one school. Teatime admin sees every account and assigns organizational tools.
- **Shared key choice**: The account-wide choice of personal or organizational. Every tool reads and changes this same choice.
- **Organizational key**: The school's key. It can be replaced by a school manager. It is never shown after it is saved, and it never reaches a teacher device or a Teatime admin.
- **Failure flag**: The school manager's signal that the organizational key has failed three times in a row. A success clears it.
- **Audit record**: One past action by an admin or a school manager. It stores the time, the actor, and the target. It does not store secrets or classroom text.
- **Teacher set**: The teachers in one school who should receive an organizational tool. The set may be the whole school, a subject, a grade, or a subject within a grade.
- **Organizational tool**: A custom tool owned at school level and assigned to a teacher set. It is distinct from a private tool a teacher kept for themselves.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A Teatime admin can identify every account's privilege from one list, change one privilege, and finish without a key appearing on screen.
- **SC-002**: A teacher can switch between personal and organizational on any tool in one action, and every other tool shows the new choice without a second switch.
- **SC-003**: A school with no usable organizational key never presents organizational mode as a working choice.
- **SC-004**: The school manager sees no failure flag after one or two organizational failures in a row, sees it after the third, and sees it clear after the next success. The key is not on that screen.
- **SC-005**: Each audited action can be read later with the time, the acting account, and the target. None of those records contain a key, a prompt, or a reply.
- **SC-006**: Assigning a tool to grade 7 science gives it to those teachers only. Grade 8 science and grade 7 history at the same school do not receive it.
- **SC-007**: A private teacher-made tool never appears in the admin assignment list. An empty organizational catalog stays empty.

## Assumptions

- Build Custom Tools remains specified and unbuilt. This feature defines how an organizational tool is assigned. It does not design the form, the hidden instructions, or the private teacher shelf.
- A private tool and an organizational tool are different. Assignment cannot promote a teacher's private tool into the school catalog.
- The three privileges are enough for this feature. Extra privileges are not invented here.
- A teacher belongs to one school. A person who works in two schools is out of scope.
- "Repeated failure" means three organizational-key failures in a row with no success between them. The count resets when a success clears the flag.
- A school key is an option only when that provider's key is saved and the school's access is active. Payment checkout itself is a later feature. The providers a teacher can choose are OpenAI and Grok.
- Personal calls stay on the teacher's own provider access and do not send that access to Teatime. Organizational calls use the school's key without placing that key on a teacher device.
- The trail covers admin and school-manager actions named in this specification. Ordinary teacher runs are not audit records. Usage counts of teacher runs stay the separate, content-free usage record already required by the product.
- Subject and grade names come from the school. This feature does not ship a fixed national list of subjects or grades.
- The hidden map from models to power levels, and the later job that proposes changes to that map, are a later admin slice. They are not required to finish this dashboard.
- Area 3 stays unbuilt. The next build described by this specification is the admin dashboard, the shared key choice, the failure flag, the audit trail, and organizational tool assignment.
