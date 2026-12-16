# Feature Specification: Publish Teacher Apps

**Feature Branch**: `010-publish-teacher-apps`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Teachers design and publish their own web pages on this platform. They describe what they want, such as a student activity, a class game, or a personal organizer, and the product writes the page and hosts it so it goes live. Later, a teacher can also drag in HTML, CSS, and JS files and host those. Published pages are served from a separate website from the one where teachers sign in, so a page cannot act as the teacher. On the hosted product, drafting, hosting, and later uploading require a paid school account. When that account ends, the addresses stop opening the pages. On a school-run copy, hosting is included and is not charged. A published page may call AI only through one helper, ask, which returns one shape: answered or refused, the fields the page asked for, and a plain reason when refused. That call uses the central school key on the school side. A personal key may help the teacher while they design, and it must never answer a visitor. Teachers can set up a class first and limit a page to students who enter that class code."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Publish a page the teacher described (Priority: P1)

A teacher describes a page in plain language. It might be a student activity, a class game, or a personal organizer. The product drafts the page and shows it to the teacher. The teacher asks for changes in plain language until it is what they wanted. They publish it and receive an address. Anyone with that address can open the live page. The teacher does not write the page themselves.

The draft and the live page both open on the published website. The website where the teacher signs in never shows them.

**Why this priority**: A live page is the value of the feature even when the page does not use AI and is not limited to a class. On the hosted product this still requires a paid school account.

**Independent Test**: With a paid school account, or on a school-run copy, describe a simple class game, ask for one change, publish it, and open the address while signed out. The game is playable on the published website. The same address on the teacher website does not show the game. An unpaid teacher on the hosted product cannot start a draft.

**Acceptance Scenarios**:

1. **Given** a paid school account on the hosted product, or a school-run copy, **When** the teacher describes a page in plain language, **Then** they see a working draft and can ask for changes in plain language before anyone else can open it.
2. **Given** a draft the teacher accepts, **When** they publish it, **Then** they receive an address on the published website and a signed-out visitor can open the page there.
3. **Given** a draft or a live page, **When** someone opens the teacher website, **Then** that page is not shown there, including the preview the teacher uses while designing.
4. **Given** a teacher on the hosted product whose school account is not paid, **When** they try to describe or publish a page, **Then** no draft is created and they are told that hosting pages requires a paid school account.
5. **Given** a school-run copy, **When** a teacher describes and publishes a page, **Then** the page goes live and the school is not asked to pay.

---

### User Story 2 - A published page cannot act as the teacher (Priority: P1)

A visitor can use the published page. They cannot use it to see the teacher's sign-in, the teacher's personal key, the school key, the teacher's private files, or work saved from another page. The page stays a stranger to the teacher website.

**Why this priority**: Publishing other people's pages on the teacher website would let a page act as the teacher. The separate website is what makes publishing safe.

**Independent Test**: Publish a page, then try from that page to open the teacher's signed-in area, read a saved file, and recover either key. Each attempt fails, and the teacher website is unchanged.

**Acceptance Scenarios**:

1. **Given** a visitor is using a published page, **When** the page tries to read the teacher's sign-in, either key, or a private file, **Then** it receives none of them.
2. **Given** a teacher is designing a page, **When** they preview it, **Then** the preview is on the published website and still cannot read the teacher's sign-in or keys.
3. **Given** two published pages, **When** a visitor uses one of them, **Then** they cannot read work the teacher kept for the other page.

---

### User Story 3 - Visitors ask through the school's key (Priority: P1)

A teacher can let visitors ask the page a question. Those answers come only from the central school key, on the school side. The page never holds a key.

On the hosted product, visitor answers require a paid school account. On a school-run copy, visitor answers use the school's central key and the school is not charged. A personal key can help the teacher design the page, because the teacher is the authority of that key and is the person at the screen. A personal key never answers a visitor.

Before the page goes live, the teacher is told whether visitors will get answers. They choose the power level for those answers and write what the helper is for. The visitor cannot replace that purpose. The page does not use a stronger level than the teacher chose. If the chosen level cannot answer, and no weaker level can, visitor answers stay off and the teacher is told in plain language, without a model name.

**Why this priority**: Visitor AI is what makes a teacher-published page more useful than a page that merely sits on a public address. It is also the path that must not leak a key.

**Independent Test**: Publish one page with visitor answers on a paid school account. Ask as a signed-out visitor and confirm an answer comes back with no key on the page. On a school-run copy with a central key, confirm the same answer path and that the school is not asked to pay. On the hosted product, confirm an unpaid teacher cannot publish that page.

**Acceptance Scenarios**:

1. **Given** a paid school account on the hosted product, **When** the teacher turns visitor answers on and publishes, **Then** a visitor's question is answered and the page never contains the school key or the teacher's personal key.
2. **Given** a school-run copy with a central school key, **When** a visitor asks a published page, **Then** the answer uses that key and the school is not asked to pay.
3. **Given** a teacher on the hosted product whose school account is not paid, **When** they try to publish a page that would answer visitors, **Then** the page is not published and they are told why before they rely on it.
4. **Given** a teacher is designing on their own screen with a personal key, **When** the page is published, **Then** that key is not in the page and a visitor cannot use it to receive an answer.
5. **Given** the teacher wrote a purpose and chose a power level, **When** a visitor asks, **Then** the answer stays within that purpose and does not use a stronger level than the teacher chose.
6. **Given** the chosen level cannot answer and no weaker level can, **When** the teacher tries to turn visitor answers on, **Then** they stay off and the teacher is told in plain language without a model name.
7. **Given** a visitor receives an answer, **When** they look at the answer, **Then** the model that wrote it is available only through the quiet info control.

---

### User Story 4 - A class code limits who can open the page (Priority: P2)

A teacher creates a class and a code before building pages for it. They can leave a page open to anyone with the address, or limit it to that class. A visitor who enters the current code can open the class pages. A visitor who does not, cannot. The code is how the teacher decides the audience. It does not grant the key, the teacher's sign-in, or private files.

**Why this priority**: A public page is already useful. Class limits are what make the page fit a real class, and they can be added after publishing works.

**Independent Test**: Create a class, publish one public page and one class page, and open both in a signed-out browser. The public page opens immediately. The class page opens only after the current code.

**Acceptance Scenarios**:

1. **Given** a teacher has no pages yet, **When** they create a class, **Then** they receive a class name and a code they can share.
2. **Given** a page limited to that class, **When** a visitor enters the current code, **Then** they can open the page.
3. **Given** a page limited to that class, **When** a visitor enters no code or an old code, **Then** the page stays closed.
4. **Given** a visitor has the current code, **When** they use the class page, **Then** they still cannot obtain a key, the teacher's sign-in, or a private file.
5. **Given** a public page, **When** a visitor opens its address, **Then** no class code is required.

---

### User Story 5 - The teacher can change, pause, and keep work (Priority: P2)

The teacher can update a live page, withdraw it, and decide whether visitor work is kept. Visitor questions and answers are discarded when the visitor leaves, unless the teacher explicitly chooses to keep work for that page. Kept work is visible to the teacher. When a paid school account ends, the addresses stop opening the pages. The teacher is told that before they rely on the account. A school-run copy is unaffected.

**Why this priority**: Publishing comes first. The teacher needs control after the page is live, and ending payment has to take the hosted pages offline.

**Independent Test**: Publish a page, update the title the visitor sees, withdraw it, and confirm the address no longer opens it. Separately, end the paid account and confirm the address no longer opens the page. On a school-run copy, confirm ending a hosted payment status does not apply.

**Acceptance Scenarios**:

1. **Given** a live page, **When** the teacher publishes a change, **Then** a new visitor sees the change.
2. **Given** a live page, **When** the teacher withdraws it, **Then** its address no longer opens the page.
3. **Given** the teacher has not chosen to keep work, **When** a visitor leaves, **Then** the teacher cannot reopen that visitor's questions or answers.
4. **Given** the teacher has explicitly chosen to keep work for that page, **When** a visitor asks, **Then** the teacher can reopen that question and answer later.
5. **Given** a paid school account ends, **When** a visitor opens an address that used to serve a page, **Then** the page does not open and the visitor is told in plain language that it is closed.
6. **Given** a school-run copy, **When** the same kind of payment status would have ended on the hosted product, **Then** the school-run pages stay available.

---

### User Story 6 - Every page asks in the same way (Priority: P1)

A generated page and, later, an uploaded page call one helper, named ask. The page sends the visitor's words and the fields it wants back, such as a score and comments. It does not send a key, a purpose, or a power level. Every reply has the same shape: whether it was answered, the requested fields when it was, and a plain reason when it was not. A generated page is written to use this helper and no other way of calling AI.

**Why this priority**: Teachers will build different tools, including ones they upload later. One call and one reply shape is what lets a new grader or activity expect the same answer every time.

**Independent Test**: Publish a page that asks for two fields. Confirm the reply contains those two fields, or a refusal in the same shape, and that a second page receives the same shape. Confirm a call that tries to send a key, a purpose, or a higher power level is refused and does not change what the page is for.

**Acceptance Scenarios**:

1. **Given** a published page asks for named fields, **When** a visitor question is allowed, **Then** the reply is answered and contains those fields.
2. **Given** a visitor question is not allowed, **When** the page calls ask, **Then** the reply is not answered and includes a plain reason, with no fields filled.
3. **Given** a generated page, **When** the teacher reads the draft, **Then** its questions go through ask and it does not contain another way of calling AI.
4. **Given** a call that includes a key, a replacement purpose, or a stronger power level, **When** ask is called, **Then** that material is ignored or refused, and the saved purpose and level stay as the teacher set them.

---

### User Story 7 - A teacher uploads a page later (Priority: P3)

After describing and publishing works, a teacher can drag in HTML, CSS, and JS files and host them on the published website. The same payment rule applies. The same separation from the teacher website applies. The uploaded page receives the same ask helper. Uploading does not place a key in the file.

**Why this priority**: The first slice is a page the teacher describes. Upload is the later way for a teacher who already has files. The helper has to be settled first so those files can call it.

**Independent Test**: This story is not part of the first validation pass. When it is built, drag in a small page that calls ask, open it on the published website, and confirm the reply shape matches a generated page. Confirm the teacher website does not serve the files.

**Acceptance Scenarios**:

1. **Given** describing and publishing already work, **When** a paid teacher on the hosted product, or any teacher on a school-run copy, drops in HTML, CSS, and JS files, **Then** those files are hosted on the published website.
2. **Given** an uploaded page calls ask, **When** a visitor uses it, **Then** the reply has the same shape as a generated page and the file contains no key.
3. **Given** an unpaid teacher on the hosted product, **When** they try to drop in files, **Then** the files are not hosted and they are told why.

---

### Edge Cases

- The teacher publishes with an empty description. No page is drafted, and they are asked what the page should be.
- The teacher turns visitor answers on without writing what the helper is for. The page is not published with answers on, and the missing purpose is explained.
- The hosted school account is not paid. No page is drafted, published, or uploaded, and the teacher is told that hosting requires a paid school account. Addresses that were live stop opening.
- A school-run copy has no central key. Pages can still be published. Visitor answers cannot be turned on, and ask returns the same refusal shape.
- The page's allowance is used up. The page stays open. The next ask is refused in the same reply shape, with a plain reason.
- The teacher changes the class code. Visitors who knew the old code must enter the new one. Pages that are public are unaffected.
- A visitor shares the class code. Anyone with the current code can open the class pages. The code does not reveal a key or private file.
- The teacher switches from a personal key to the school key while designing. Design help follows the key they are using now. A live page's visitor answers still use only the central school key.
- A visitor question asks for the key, the teacher's files, or another class's kept work. The answer contains none of that.
- The teacher withdraws a page while a visitor has it open. The next request finds the page closed.
- A school-run copy offers hosting and visitor answers without a payment step. The hosted product does not host a page for an unpaid account.
- An uploaded or generated page asks for fields the teacher did not need to list in advance. The reply still uses the one shape. The saved purpose is not replaced by those fields.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A signed-in teacher on a paid hosted school account, or any teacher on a school-run copy, MUST be able to describe a page in plain language and receive a working draft. An unpaid teacher on the hosted product MUST NOT receive a draft.
- **FR-002**: The teacher MUST be able to request changes in plain language and see the revised draft before the page is public.
- **FR-003**: Publishing MUST place the page on the published website and give the teacher an address a signed-out visitor can open.
- **FR-004**: The teacher website MUST NOT show a draft or a published page, including the preview used while designing.
- **FR-005**: A published page MUST NOT be able to read or use the teacher's sign-in, personal key, school key, private files, or work kept for another page.
- **FR-006**: Drafting, previewing, publishing, and later uploading on the hosted product MUST require a paid school account. A school-run copy MUST allow the same actions without payment. A page that does not answer visitors still requires that paid account on the hosted product.
- **FR-007**: Visitor answers MUST be available only through the central school key on the school side. On the hosted product this REQUIRES a paid school account. On a school-run copy this uses the school's central key and MUST NOT require payment.
- **FR-008**: A personal key MUST NEVER be used to answer a visitor. The product MUST refuse that choice and explain why before the teacher publishes.
- **FR-009**: A visitor answer MUST be produced on the school side. The page and the answer MUST NOT contain a key.
- **FR-010**: The teacher MUST write the helper's purpose before visitor answers can be turned on. A visitor MUST NOT be able to replace that purpose.
- **FR-011**: The teacher MUST choose the power level for visitor answers. The page MUST NOT use a stronger level. When the chosen level cannot answer and no weaker level can, visitor answers MUST stay off and the teacher MUST be told in plain language without a model name.
- **FR-012**: Before a page with visitor answers goes live, the teacher MUST be shown that visitors will receive answers and MUST be shown the allowance those answers draw from.
- **FR-013**: When visitor answers are off, the central key is missing, or the allowance is used up, ask MUST refuse in its normal reply shape and MUST NOT return filled fields. When the hosted account is not paid, the page MUST NOT open.
- **FR-014**: A teacher MUST be able to create a class and a code before creating pages, and MUST be able to leave a page public or limit it to that class.
- **FR-015**: A visitor who enters the current class code MUST be able to open that class's pages. A visitor who does not MUST NOT.
- **FR-016**: A class code MUST grant access only to that class's pages. It MUST NOT grant a key, the teacher's sign-in, or private files.
- **FR-017**: When the teacher changes the class code, visitors who knew the old code MUST enter the new code before opening that class's pages again.
- **FR-018**: The teacher MUST be able to update a live page and MUST be able to withdraw it. A withdrawn address MUST NOT open the page.
- **FR-019**: Visitor questions and answers MUST be discarded when the visitor leaves, unless the teacher has explicitly chosen to keep work for that page. Kept work MUST be visible to that teacher.
- **FR-020**: When a paid school account ends, its published addresses MUST stop opening the pages, with a plain explanation to the visitor. A school-run copy MUST be unaffected. The teacher MUST be told this before relying on the hosted account.
- **FR-021**: A visitor answer MUST name the model that wrote it only through the quiet info control.
- **FR-022**: Every generated page, and every later uploaded page, MUST call one helper named ask. A generated page MUST NOT include another way of calling AI.
- **FR-023**: ask MUST accept the visitor's words and the fields the page wants back. It MUST NOT accept a key, a replacement purpose, or a power level. The saved purpose and the teacher's power level MUST stay in force.
- **FR-024**: Every ask reply MUST use one shape: whether it was answered, the requested fields when it was, and a plain reason when it was not. A refusal MUST use that same shape.
- **FR-025**: After the first slice, a teacher who may publish MUST be able to drag in HTML, CSS, and JS files and host them on the published website. Those files MUST receive the same ask helper and MUST NOT be given a key. Upload is not part of the first slice.

### Key Entities

- **Published page**: A page a teacher described, or later uploaded. It has a purpose, an address on the published website, an owner, a public or class audience, whether visitors may ask, the power level for those answers, whether visitor work is kept, and whether it is a draft, live, or withdrawn.
- **Class**: A named group the teacher creates before assigning pages. It has a current code. Pages may be limited to it.
- **Visitor exchange**: One question from a visitor and the answer, if an answer was allowed. It is kept only when the teacher has explicitly chosen to keep work for that page.
- **Allowance**: The limit on visitor answers for a page, visible to the teacher before the page goes live. When it is used up, further asks are refused in the normal reply shape.
- **Ask**: The only call a page makes for an answer. It carries the visitor's words and the fields wanted back. The reply is one shape for a success and a refusal.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher who describes a simple activity can reach a live page on the published website in one sitting, in under 15 minutes, without writing the page themselves.
- **SC-002**: In a pass over the teacher website and the published website, no draft and no live page is served from the teacher website.
- **SC-003**: Attempts to recover a key, a teacher sign-in, or a private file from a published page all fail, including from a preview and from a visitor who has a class code.
- **SC-004**: On the hosted product, a page address opens only while the school account is paid. When it ends, the address stops opening the page. On a school-run copy, the page stays available and a visitor receives an answer from the school's central key with no payment step.
- **SC-005**: An unpaid teacher on the hosted product cannot draft or publish a page. A teacher designing with a personal key does not leave that key in the published page, and a visitor cannot obtain an answer from it.
- **SC-006**: A class page opens for a visitor who enters the current code and stays closed for a visitor who does not. A public page opens with no code.
- **SC-007**: When visitor answers are off, missing a central key, or over the allowance, ask returns the same refusal shape and no filled fields. When the hosted account is unpaid, the page address does not open the page.
- **SC-009**: Two different pages, one generated and one that asks for different fields, both receive the same reply shape.
- **SC-008**: Unless the teacher has explicitly chosen to keep work, the teacher cannot reopen a visitor's question or answer after the visitor leaves.

## Assumptions

- The teacher describes the page. The product writes it. The teacher is not expected to supply the page themselves.
- The published website and the teacher website belong to the same installation. The hosted product remains one hosted installation with two websites. A school-run copy remains one school-run installation with two websites.
- A personal key may be used only by the teacher who owns it, on their own screen, while designing. Design follows the key rules the product already uses for chat.
- Visitor answers always go to the school side. The page receives the answer and never the key.
- The teacher chooses whether each page is public or limited to a class. A class code is an audience control. People will share codes, and that sharing is accepted.
- An allowance always exists for visitor answers, so one public page cannot draw on the school key without a visible limit. The teacher sees that limit before publishing. The plan sets the default size.
- The product does not review the contents of a page before it goes live. Withdrawing a page is the teacher's control. Isolation from the teacher website is the protection for the teacher's account and keys.
- Visitor work follows the existing rule that student work stays ephemeral unless the teacher explicitly saves it.
- This brief is the third product area. The constitution still leaves that area empty, so implementation waits on an amendment that names it. The design is requested now. Visitor answers use the school-side call path that already exists for school keys.
- Drag-and-drop upload is a later slice. The first slice is a page the teacher describes, hosted and able to call ask.
- Student accounts, a roster, and content approval are out of scope. The class code is the only visitor check in this feature. This feature does not add a new payment checkout. It uses the paid school account the product already has.
