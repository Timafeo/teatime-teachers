# Feature Specification: AI Powered Grading

**Feature Branch**: `011-ai-powered-grading`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "Add a classroom tool, AI Powered Grading. The teacher submits a mark scheme. The assistant reads it once and builds a blank marking sheet of the questions, maximum marks, empty scores, and empty justifications, including parts. That sheet is kept with the mark scheme for the visit and is sent again on later requests. The page makes it clear the mark scheme has been read and student work can now be marked. The teacher uploads one student work as a PDF. Each marking pass is a fresh run with the mark scheme, the student work, and the blank sheet, and the reply is kept only when it fills that same sheet. The teacher chooses how many passes to run, from a repeated automatic sequence that does not read the mark scheme again. After the passes, the teacher reviews which questions received the same mark every time and which did not, comparing the numbers only, and can read every justification. The teacher can download the final selected marks and justifications as a Word document."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Read the mark scheme once (Priority: P1)

A teacher opens AI Powered Grading and adds a mark scheme as a PDF. The assistant reads that mark scheme once and prepares a blank marking sheet: every question and every part has a label, a maximum mark, no awarded mark, and no justification. The sheet can nest parts the way the mark scheme does, such as question 1 with parts a and b. The sheet stays with the mark scheme on the teacher's device for this visit, including if the page is refreshed, and it is sent again whenever that mark scheme is used to mark work.

The page then shows the questions and parts with their maximum marks, and the awarded marks are still empty. A plain sentence says the mark scheme has been read and a student's work can now be marked. The teacher does not have to read the mark scheme again before marking.

**Why this priority**: Every later pass depends on one locked reading of the mark scheme. If that reading is wrong or invisible, the marks are not worth making.

**Independent Test**: Add a mark scheme that contains numbered questions and lettered parts. Confirm the question list and maximum marks appear, a plain sentence says marking can start, no awarded marks are filled, and refreshing the page still shows the same list without reading the mark scheme again.

**Acceptance Scenarios**:

1. **Given** a teacher opens AI Powered Grading, **When** they add a mark scheme PDF, **Then** the assistant reads it once and prepares a blank sheet of the questions and parts.
2. **Given** the reading succeeded, **When** the teacher looks at the page, **Then** they see each question and part with its maximum mark, the awarded marks are empty, and a plain sentence says the mark scheme has been read and a student's work can be marked.
3. **Given** a usable sheet exists, **When** the teacher refreshes the tool page during this visit, **Then** the same sheet and mark scheme are still there and the mark scheme is not read again.
4. **Given** a usable sheet exists, **When** the teacher starts marking, **Then** that same blank sheet is used and the mark scheme is not read again.
5. **Given** the reading finds no questions, or a maximum mark that is not greater than zero, **When** the reading finishes, **Then** no sheet is kept, the teacher sees one plain message, and student work cannot be marked.
6. **Given** the teacher adds a file that is not a PDF, **When** they try to use it as the mark scheme, **Then** it is refused in plain language and is not treated as read.

---

### User Story 2 - Mark one student's work over several passes (Priority: P1)

After the sheet is ready, the teacher chooses how many passes to run. The choice starts at 3 and can be set from 1 to 5. They add one student work as a PDF and start marking. The passes run one after another without another click for each pass. Each pass is a fresh marking. It receives the mark scheme PDF, the student PDF, and the blank sheet, and it does not receive the marks or justifications from any other pass.

A pass is kept only when the reply is that same sheet filled in and nothing else: the same questions, in the same order, with the same labels, the same maximum marks, and the same parts, plus an awarded mark and a justification on every question and part. The page shows which pass is underway. The teacher can stop the remaining passes. Passes already kept stay.

**Why this priority**: Repeated independent markings are how the teacher sees whether a mark is stable.

**Independent Test**: With a ready sheet, set the count to 3, add one student PDF, and start. Confirm three separate kept passes can result, each pass was marked without the others' marks, the mark scheme was not read again, and stopping after the first kept pass leaves that pass and runs no further pass.

**Acceptance Scenarios**:

1. **Given** a usable sheet, **When** the teacher looks at the pass count before marking, **Then** it shows 3 and they can change it to any whole number from 1 to 5.
2. **Given** the teacher has set the count and added one student PDF, **When** they start marking, **Then** that many passes run one after another, and the teacher does not start each pass separately.
3. **Given** a pass is running, **When** the teacher looks, **Then** they can tell which pass is underway, such as the second of three.
4. **Given** any pass, **When** it is marked, **Then** it receives the mark scheme, the student work, and the blank sheet, and it does not receive another pass's awarded marks or justifications.
5. **Given** a reply fills the same sheet, with each awarded mark a number from 0 through that question's maximum and each justification written, **When** the pass finishes, **Then** that reply is kept as its own pass for this student work.
6. **Given** a reply changes a label, a maximum, the order, or the parts, leaves a mark or justification empty, puts a mark below 0 or above the maximum, or adds writing outside the sheet, **When** the pass finishes, **Then** that reply is not kept.
7. **Given** passes are still to run, **When** the teacher stops them, **Then** passes already kept remain and no further pass starts.
8. **Given** the student file is not a PDF, **When** the teacher tries to mark it, **Then** it is refused in plain language and no pass starts.

---

### User Story 3 - See which marks stayed the same (Priority: P1)

When the run has finished, the teacher sees the paper as questions and parts. For each one, they can see whether every kept pass awarded the same number. A question is the same only when those numbers are equal. Justifications are not compared. A question is judged on its own number, and each part is judged on its own number, so a question can match while one of its parts does not. Where the numbers differ, the teacher sees each kept pass's number. For every question and part, the teacher can open the justification from every kept pass.

**Why this priority**: The value of repeating the marking is to show agreement and disagreement, not to hide it inside one average.

**Independent Test**: Finish a run of at least two kept passes in which one question received the same number every time and another did not. Confirm the first is shown as the same, the second shows each pass's number, and opening a question shows a justification from each kept pass. Change only a justification and confirm that does not make a matching number look different.

**Acceptance Scenarios**:

1. **Given** two or more passes were kept, **When** the teacher opens the review, **Then** each question and part shows whether every kept pass awarded the same number.
2. **Given** every kept pass awarded the same number on a question, **When** the teacher reviews it, **Then** it is shown as the same even if the justifications differ.
3. **Given** the kept passes awarded different numbers on a part, **When** the teacher reviews it, **Then** it is shown as different and each kept pass's number is visible.
4. **Given** a question's own number matches and a part's number does not, **When** the teacher reviews them, **Then** the question is shown as the same and the part is shown as different.
5. **Given** a kept pass, **When** the teacher asks to see why a mark was given, **Then** they can read that pass's justification for that question or part.
6. **Given** a pass was not kept, **When** the teacher reviews agreement, **Then** that pass is not counted as a matching or a differing mark.
7. **Given** 7 and 7.0 were awarded, **When** the teacher reviews that question, **Then** those count as the same number.

---

### User Story 4 - The papers stay for this visit only (Priority: P1)

The mark scheme, the blank sheet, the student work, and the passes stay with the signed-in teacher while they remain on the tool, including a refresh. They are not saved to the account and they do not appear in chat. Leaving the tool or signing out clears them. Another teacher on the same device does not see them. A Word document already downloaded stays on the teacher's own computer.

With the teacher's own key, the reading and each pass happen on the device, and the papers and marks are not sent to Teatime to complete them. With the school key, the teacher sees the same pages and the same passes, the school key never reaches the device, and the school does not keep the files or the marks after the teacher leaves. If the school has not allowed the tool, nothing is read and nothing is marked. If the chosen power level cannot read a PDF, the existing power-level rule applies, and the key is not switched in order to read it.

**Why this priority**: The tool handles a mark scheme and a student's script. Those must not become a saved record, and the school key must not reach the teacher.

**Independent Test**: On a personal key, read a mark scheme and keep one pass, then confirm the papers and marks were not sent to Teatime. Leave the tool and confirm they are gone from the account and from chat. On a school key, confirm the same pages work, the school key is not on the device, and leaving removes the files and marks.

**Acceptance Scenarios**:

1. **Given** the teacher is using their own key, **When** a reading and a pass complete, **Then** the device does not send the mark scheme, the student work, the sheet, or the marks to Teatime.
2. **Given** the teacher is using the school key, **When** they read a mark scheme and run a pass, **Then** they use the same pages as with their own key, each pass is still separate, and the school key never reaches the device.
3. **Given** a school-key visit has finished, **When** the teacher leaves the tool, **Then** the school does not keep the files or the marks.
4. **Given** a sheet and passes exist, **When** the teacher leaves the tool or signs out, **Then** those materials are not in the account and not in chat. A Word document downloaded earlier still opens for the teacher who downloaded it.
5. **Given** a sheet exists for one teacher, **When** another teacher uses the same device, **Then** they do not see that sheet, the files, or the passes.
6. **Given** the school has not allowed the tool, **When** the teacher opens it and tries to start, **Then** no reading and no pass runs.
7. **Given** the chosen power level cannot read a PDF, **When** the teacher adds one, **Then** the existing power-level rule is followed, the key is not switched, and no pass is shown as kept unless a reading or marking actually completed.
8. **Given** a pass was kept, **When** the teacher looks for what produced it, **Then** they find that only on the existing quiet info control, and the hidden wording of the reading is not on the page.
9. **Given** a usage record is written for the run, **When** that record is inspected, **Then** it does not contain the mark scheme, the student work, the sheet, the marks, or the justifications.

---

### User Story 5 - Download the marks that were chosen (Priority: P2)

Where every kept pass agrees, that number is the selected mark, and the justification that goes with it is the one from the earliest kept pass. Where the numbers differ, the teacher chooses which kept pass supplies the mark and the justification. Until every differing question and part has a choice, the document cannot be downloaded. The teacher then downloads one Word document of the final selected marks and justifications. The document includes every question and part, its maximum, its selected mark, its selected justification, and the total. The total adds only the questions and parts that have no further parts, so a question that has parts is not added again on top of those parts.

**Why this priority**: The review shows uncertainty. The document is the set of marks the teacher is willing to keep.

**Independent Test**: With one agreed question and one differing question, confirm the document cannot be downloaded until the differing question has a chosen pass. After the choice, download a Word document and confirm it contains the agreed mark, the chosen mark, both justifications, the maxima, and a total that does not add a parent question on top of its parts.

**Acceptance Scenarios**:

1. **Given** every kept pass agrees on a question, **When** the review is shown, **Then** that number is already the selected mark and the accompanying justification is from the earliest kept pass.
2. **Given** the kept passes differ on a question or part, **When** the teacher has not chosen one of those passes, **Then** a Word document cannot be downloaded.
3. **Given** the teacher chooses one kept pass for a differing question, **When** they download the document, **Then** that pass's mark and justification are the ones in the document.
4. **Given** only one pass was kept, **When** the review is shown, **Then** its marks are the selected marks and the document can be downloaded without a further choice.
5. **Given** selection is complete, **When** the teacher downloads, **Then** they receive one Word document containing every question and part, each maximum, each selected mark, each selected justification, and the total.
6. **Given** a question has parts, **When** the total is calculated, **Then** the parts count toward the total and the question's own mark is not added on top of them.
7. **Given** the teacher has not finished choosing, **When** they view the review, **Then** they do not see a single total presented as the final mark.

---

### User Story 6 - Mark another student, or read a new mark scheme (Priority: P2)

The sheet stays in place so the teacher can mark another student against the same mark scheme. Choosing a different student's work clears the previous student's passes before any new pass runs. The new work is marked from the same blank sheet. Replacing the mark scheme is a new reading: the old sheet and any passes are cleared, and the teacher must confirm that when a sheet or passes already exist. Student work cannot be marked until the new reading has produced a usable sheet.

**Why this priority**: A marking session is more than one script, but the marks from one student or one mark scheme must not be presented as belonging to another.

**Independent Test**: Mark one student, then replace the PDF with a second student. Confirm the first student's passes are gone and the question list is unchanged. Then replace the mark scheme, confirm the warning, and confirm the old questions and passes are gone until a new reading succeeds.

**Acceptance Scenarios**:

1. **Given** passes exist for the current student, **When** the teacher replaces the student PDF, **Then** those passes are cleared before any new pass, and the blank sheet stays the same.
2. **Given** a sheet or passes exist, **When** the teacher chooses a different mark scheme, **Then** they are asked to confirm before the sheet and passes are cleared.
3. **Given** the teacher confirms a new mark scheme, **When** the old sheet is cleared, **Then** student work cannot be marked until a new reading produces a usable sheet.
4. **Given** the teacher does not confirm, **When** they return to the page, **Then** the existing sheet and passes are unchanged.

---

### User Story 7 - A failed pass stays out of the review (Priority: P2)

If a pass cannot be kept, the teacher sees one plain sentence for that pass. Later passes still run. The failed pass is not shown as a finished set of marks. If every pass fails, the page says the work could not be marked, and there is no review to export. A stop by the teacher is not described as a failed pass.

**Why this priority**: One unusable reply must not wipe out the passes that were kept, and it must not look like a real mark.

**Independent Test**: Cause the second of three passes to return a paragraph instead of the sheet. Confirm the first and third can still be kept, the second is explained in one plain sentence, and a run in which every pass fails offers no document.

**Acceptance Scenarios**:

1. **Given** one pass cannot be kept, **When** later passes are still queued, **Then** those later passes still run.
2. **Given** a pass was not kept, **When** the teacher reads the page, **Then** they see one plain sentence for that pass and its reply is not shown as marks.
3. **Given** no pass was kept, **When** the run finishes, **Then** the teacher is told the work could not be marked, and no document is offered.
4. **Given** the teacher stopped the run after one kept pass, **When** they read the page, **Then** that pass remains and the stop is not shown as a failed marking.

---

### Edge Cases

- The mark scheme uses nested parts several levels deep. Each level has its own label, maximum, awarded mark, and justification, and agreement is judged at each level on its own.
- Two parts share the same label, such as two questions that each have a part "a". They stay distinct by their place on the sheet, and a pass that swaps or merges them is not kept.
- A mark of 0 is a real mark when the maximum is greater than 0. It can be kept and compared.
- Half marks are allowed. 1.5 and 1.50 are the same number. 1.5 and 2 are not.
- A parent question's awarded mark does not have to equal the sum of its parts for the pass to be kept. The total shown to the teacher still counts the parts rather than adding the parent again.
- The teacher asks for one pass. The review treats that pass as the selected marks, and agreement means that single number.
- The teacher asks for five passes and two are not kept. Agreement is judged only across the three that were kept. The two failures remain visible as plain sentences.
- All kept passes agree on every number. The document can be downloaded without the teacher picking a pass.
- The teacher changes the pass count after a run has finished. The finished passes stay until the teacher starts marking again. Starting again uses the new count and replaces the passes for the current student work.
- The teacher changes the pass count while a run is underway. The count chosen at the start of that run remains the count for that run.
- The teacher refreshes the page during this visit. The mark scheme, the blank sheet, the current student work, and any passes already kept are still there. A run that was underway does not continue by itself. The teacher can review the passes already kept. Starting marking again replaces those passes with a new full run of the chosen count.
- The teacher leaves the tool, signs out, or another teacher uses the same device. The mark scheme, the sheet, the student work, and the passes are gone. A Word document already downloaded stays with the teacher who downloaded it.
- The chosen power level cannot read a PDF. The existing power-level rule applies: a weaker level that can read it is used quietly, and a stronger level is used only with the teacher's consent. Without a way to read the PDF, nothing is marked and the page says so in plain language.
- The selected key cannot read PDFs at all. The teacher sees one plain sentence. The key is not switched.
- The school has not allowed this tool for that teacher. No reading and no pass runs.
- The teacher tries to add a second student work alongside the first. The tool holds one student work at a time. The new file replaces the previous one, and previous passes are cleared before any new pass.
- A reply awards a mark above the maximum, or leaves the justification blank, or surrounds the sheet with an explanation. That pass is not kept.
- The downloaded document is opened. It is a real Word document of the selected marks and justifications, not the review of every pass and not a chat reply renamed as a file.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: AI Powered Grading MUST be available with the other classroom tools, under that name.
- **FR-002**: The teacher MUST be able to add one mark scheme as a PDF. A file that is not a PDF MUST be refused in plain language and MUST NOT be treated as read.
- **FR-003**: Adding a mark scheme MUST cause one reading. That reading MUST produce a blank marking sheet and MUST NOT award any marks.
- **FR-004**: The blank sheet MUST list every question the reading found. Each question MUST have a label, a maximum mark greater than zero, no awarded mark, and no justification. A question MAY contain parts, and each part MUST use that same shape, including further parts.
- **FR-005**: The blank sheet MUST stay with the mark scheme on the device for this visit, including a refresh of the tool page, and MUST be sent again with every marking pass that uses that reading.
- **FR-006**: After a usable sheet exists, the page MUST show the questions and parts with their maximum marks and empty awarded marks, and MUST say in plain language that the mark scheme has been read and a student's work can be marked.
- **FR-007**: If the reading finds no questions, or any maximum mark that is not greater than zero, the sheet MUST NOT be kept, the teacher MUST see one plain message, and student work MUST NOT be accepted for marking.
- **FR-008**: A usable sheet MUST stay locked for later passes. Marking student work MUST NOT read the mark scheme again and MUST NOT build a new sheet.
- **FR-009**: Before marking starts, the teacher MUST be able to choose a whole number of passes from 1 to 5. The choice MUST start at 3. The page MUST NOT offer a count outside that range.
- **FR-010**: After a usable sheet exists, the teacher MUST be able to add one student work as a PDF. A file that is not a PDF MUST be refused in plain language, and no pass MUST start from it.
- **FR-011**: Starting marking MUST run the chosen number of passes, one after another, without asking the teacher to start each pass. The count chosen when the run starts MUST remain the count for that run.
- **FR-012**: Each pass MUST be a fresh marking. It MUST receive the mark scheme PDF, the student PDF, and the blank sheet from the locked reading. It MUST NOT receive another pass's awarded marks or justifications.
- **FR-013**: A pass MUST be kept only when the reply is the locked sheet filled in and nothing else: the same questions, the same order, the same labels, the same maximum marks, and the same nesting of parts, with an awarded mark and a justification on every question and part.
- **FR-014**: A kept awarded mark MUST be a number from 0 through that item's maximum, and half marks MUST be allowed. A missing mark, a mark outside that range, a blank justification, a changed label or maximum, a missing or extra question or part, a reordered sheet, or any writing outside the sheet MUST NOT be kept.
- **FR-015**: Each kept pass MUST be held separately for the current student work. The page MUST show which pass is underway in plain language while the run continues.
- **FR-016**: The teacher MUST be able to stop a run that is underway. Passes already kept MUST remain, and no further pass MUST start. Stopping MUST NOT be described as a failed pass.
- **FR-017**: A pass that is not kept MUST be reported in one plain sentence. Later passes in that run MUST still run. An unkept pass MUST NOT appear as marks and MUST NOT be included when agreement is judged.
- **FR-018**: If no pass is kept, the teacher MUST be told that the work could not be marked, and the page MUST NOT offer a review of marks or a document.
- **FR-019**: After the run finishes with at least one kept pass, the teacher MUST see each question and each part, and whether every kept pass awarded the same number. Sameness MUST compare the awarded numbers only. Justifications MUST NOT decide sameness. Numbers that are equal, including 7 and 7.0, MUST count as the same.
- **FR-020**: A question and each of its parts MUST be compared separately. A matching question MUST be able to contain a part whose numbers differ.
- **FR-021**: Where numbers differ, the teacher MUST be able to see the awarded number from each kept pass. For every question and part, the teacher MUST be able to read the justification from each kept pass.
- **FR-022**: Where every kept pass awarded the same number, that number MUST be the selected mark, and the justification that accompanies it for the document MUST be the justification from the earliest kept pass.
- **FR-023**: Where the kept passes differ, the teacher MUST choose which kept pass supplies the selected mark and the selected justification. The document MUST NOT be available until every differing question and part has a choice.
- **FR-024**: With only one kept pass, that pass's marks MUST be the selected marks, and the document MUST be available without a further choice.
- **FR-025**: The teacher MUST be able to download one Word document of the final selected marks and justifications. The document MUST be a real Word document. It MUST include every question and part, its maximum mark, its selected mark, and its selected justification, plus the total of the selected marks against the total of the maximum marks.
- **FR-026**: The total MUST add the selected marks of items that have no further parts. An item that has parts MUST NOT also add its own mark on top of those parts. The same rule MUST be used for the total of the maximum marks. A single final total MUST NOT be shown as the result before every differing item has a choice.
- **FR-027**: The document MUST contain the selected marks and justifications only. It MUST NOT list the other passes, and it MUST NOT be chat text offered as a file.
- **FR-028**: Replacing the current student work MUST clear that student's passes before any new pass runs, and MUST keep the same blank sheet.
- **FR-029**: Replacing the mark scheme when a sheet or passes already exist MUST ask the teacher to confirm. Confirming MUST clear the sheet and the passes and MUST require a new reading before any student work is marked. Declining MUST leave the sheet and passes unchanged.
- **FR-030**: The mark scheme, the blank sheet, the student work, and the passes MUST remain for the signed-in teacher during this visit, including a refresh. Leaving the tool or signing out MUST clear them. Another teacher on the same device MUST NOT see them. They MUST NOT be saved to the account and MUST NOT appear in chat. A document the teacher already downloaded stays with that teacher.
- **FR-031**: A usage record for this tool MUST NOT store the mark scheme, the student work, the sheet, the marks, or the justifications.
- **FR-032**: With the teacher's own key, the reading and each pass MUST run on the device. The device MUST NOT send the mark scheme, the student work, the sheet, or the marks to Teatime in order to complete them.
- **FR-033**: With the school key, the teacher MUST use the same pages and the same pass rules. Each pass MUST still be a separate marking. The school key MUST NOT reach the device, and the school MUST NOT keep the files or the marks after the teacher leaves the tool.
- **FR-034**: When the chosen power level cannot read a PDF, the tool MUST follow the existing power-level rule. It MUST NOT switch keys to read the file. If the PDF cannot be read, the teacher MUST see one plain sentence and no pass MUST be presented as kept.
- **FR-035**: If the school has not allowed this tool for that teacher, no reading and no pass MUST run.
- **FR-036**: Each kept pass MUST name what produced it only through the existing quiet info control. The hidden wording of the reading and of a pass MUST NOT be shown on the page.
- **FR-037**: The tool MUST hold one student work at a time. It MUST NOT mark a class set in one run.
- **FR-038**: Changing the pass count after a finished run MUST NOT by itself discard passes or start a new run. Starting marking again MUST use the count currently chosen and MUST replace the passes for the current student work.
- **FR-039**: A refresh during a run that is underway MUST keep the passes already kept and MUST NOT continue the remaining passes by itself. Those kept passes MUST be reviewable under the same agreement rules. Starting marking again MUST replace them with a new full run.

### Key Entities

- **Mark scheme**: The single PDF the teacher supplies as the basis for marking. It is read once to build the blank sheet, then sent again unchanged with each pass.
- **Blank marking sheet**: The locked list of questions and parts from one reading. Each item has a label, a maximum mark, an empty awarded mark, and an empty justification, and may contain parts of the same kind. Later passes fill a copy of this sheet. They do not replace it.
- **Student work**: The single student PDF being marked in this run. Replacing it starts a new set of passes against the same blank sheet.
- **Marking pass**: One fresh marking of the current student work. It is kept only when it is a filled copy of the blank sheet. Kept passes for the same work are separate and are not shown to each other.
- **Selected mark**: The awarded mark kept for the document. It is the agreed number when every kept pass matches, or the number from the pass the teacher chooses when they differ. The selected justification comes from the earliest kept pass when the numbers match, and from the chosen pass when they differ.
- **Grading visit**: The mark scheme, blank sheet, current student work, pass count, kept passes, and choices for this visit on this device. It is not an account save.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a teacher adds a readable mark scheme, they can see every found question and part with its maximum mark, and a plain statement that student work can be marked, before any student file is added.
- **SC-002**: A teacher who already has a ready sheet can start the chosen number of passes with one action, and can tell which pass is underway while they wait.
- **SC-003**: In a review of two or more kept passes, every question whose awarded numbers all match is shown as the same, and every question whose awarded numbers do not all match shows each of those numbers. Changing a justification without changing the number does not move a question from same to different.
- **SC-004**: A teacher can open a justification for every kept pass on every question and part in the review.
- **SC-005**: A teacher can download one Word document once selection is complete, and cannot download it while any differing question or part still has no choice. In a check of that document, every selected mark and its justification is present, and a parent question is not added on top of its parts in the total.
- **SC-006**: After the teacher leaves the tool, the mark scheme, the student work, the sheet, and the passes are not in the account and not in the teacher's chats. A document downloaded before leaving still opens as a Word document.
- **SC-007**: On the teacher's own key, completing a reading and a marking pass does not send the mark scheme, the student work, or the marks to Teatime. On a school key, the school key never appears on the device.
- **SC-008**: Across a run of three requested passes in which the second reply is not the sheet, the first and third can still be kept, the second is explained in one plain sentence, and a run with no kept pass offers no document.
- **SC-009**: Replacing the student work keeps the same question list and shows none of the previous student's marks. Replacing the mark scheme removes that question list until a new reading succeeds.
- **SC-010**: A teacher with both PDFs can reach a one-pass review without a second reading of the mark scheme.

## Assumptions

- AI Powered Grading is a packaged classroom tool. Work Feedback, Exam Builder, chat, and the other classroom tools stay as they are. This tool does not take a mark scheme from Exam Builder by itself, and it does not mark a whole class in one run.
- Both files are PDFs for this tool. A photo, a Word document, or a pasted script is not a mark scheme or a student work here. The teacher is told that in plain language.
- The blank sheet and every kept pass use the shape supplied with this request, so a less capable assistant can fill it. The sheet is one list of questions. Each question has a label (`question`), a maximum mark (`max_score`), an awarded mark (`score`, empty on the blank sheet and a number on a kept pass), a justification (`justification`, empty on the blank sheet and written on a kept pass), and optional parts (`sub_questions`) of that same shape. A kept pass must match the locked labels, maxima, order, and parts, and must contain nothing outside that sheet.

```json
{
  "type": "object",
  "properties": {
    "questions": {
      "type": "array",
      "items": {
        "$ref": "#/$defs/q"
      }
    }
  },
  "$defs": {
    "q": {
      "type": "object",
      "properties": {
        "question": { "type": "string" },
        "max_score": { "type": "number" },
        "score": { "type": ["number", "null"] },
        "justification": { "type": "string" },
        "sub_questions": {
          "type": "array",
          "items": { "$ref": "#/$defs/q" }
        }
      },
      "required": ["question", "max_score", "score", "justification"]
    }
  }
}
```

- "The same every pass" means every kept pass, not a majority. A number shared by two passes of three is still shown as different, and the teacher chooses which pass to keep for that item.
- When the numbers already agree, the document uses the earliest kept pass's justification so the teacher is not forced to pick among identical marks. The other justifications remain readable on the page.
- The teacher picks a whole kept pass for a differing item. They do not type a new mark that none of the passes awarded.
- The pass count starts at 3 because one pass cannot show agreement, and more than 5 passes is left out of this version so a marking does not run away. The teacher can still choose 1 when they want a single marking.
- Passes run one after another so the page can show which pass is underway. They are not combined into one request.
- A parent mark is stored and compared, but it is not required to equal the sum of its parts. The total the teacher sees uses the items with no further parts, which avoids counting the same marks twice.
- Student work stays on the device for the visit only. Downloading the Word document is the teacher's copy. This feature does not add an account save for the script or the passes.
- A refresh keeps the visit. It does not resume a run that was interrupted. Passes already kept can be reviewed. Starting marking again replaces them with a new full run of the chosen count rather than filling only the missing passes.
- Own-key and school-key behavior follows the rules already used by classroom tools. The school must have allowed the tool. Usage records may note the tool, the provider, and token counts, and they do not keep the papers or the marks.
- The existing quiet info control names what produced each kept pass. The page does not show the hidden wording, and it does not show the sheet's raw record as the way the teacher reads the paper.
- The existing power-level rule decides what happens when the chosen level cannot read a PDF. This feature does not add a model picker.
- Leaving the tool means going to another part of the product, closing the tool, or signing out. The downloaded file is outside the visit and is not deleted from the teacher's own computer.
