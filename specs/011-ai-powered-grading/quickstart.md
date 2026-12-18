# Quickstart: AI Powered Grading

Prove the marking visit in the browser. No new test runner. Use the local app at `http://localhost:3000` with egress at `http://localhost:3001`.

The sheet rules are in [data-model.md](./data-model.md). The school body and the sentences are in [contracts/grading.md](./contracts/grading.md).

## Before

1. Sign in as a teacher with a personal OpenAI key, and as a teacher whose school OpenAI key is selected.
2. Have two text PDFs: a mark scheme with question 1 worth 2 marks and parts a and b worth 1 each, and one student script that answers them. Have a second student PDF, a `.docx`, and a ZIP.
3. Set the tool's power level to Medium before the happy path. The quiet info control is the existing "i" on a kept pass.

## The mark scheme is read once

1. Open AI Powered Grading. Add the mark scheme. Confirm the notice "Reading the mark scheme."
2. Confirm the page lists question 1 and parts a and b with their maximum marks, no awarded marks, and the sentence "The mark scheme has been read. You can mark a student's work."
3. Refresh the page. Confirm the same list is still there and the mark scheme is not read again.
4. Add the `.docx` and the ZIP as a mark scheme. Confirm "That file needs to be a PDF." and that the ready list is unchanged.
5. On a personal key, confirm the reading does not call Teatime with the PDF or the sheet. The usage note, if it is sent, has counts only.

## Several passes, then the review

1. Leave the pass count at 3. Add the student PDF and start. Confirm the notices run from "Marking pass 1 of 3" through pass 3 without another click, and each kept pass has its own info control.
2. Confirm a question whose three marks match is shown as the same, including when the justifications differ. Confirm a question whose marks differ shows each pass's number. Open a justification from each kept pass.
3. Stop a later run after pass 1. Confirm "Marking stopped.", pass 1 remains, and pass 2 does not start.
4. Set the count to 1 and mark again. Confirm the new run replaces the earlier passes and the document can be downloaded without choosing a pass.
5. With two kept passes that disagree on one part, confirm the download stays disabled and the page says "Choose a mark for each question that differed." Choose the later pass. Download `ai-powered-grading.docx` and confirm it contains the agreed mark, the chosen mark, both justifications, the maxima, and a total that does not add question 1 on top of parts a and b.

## Another script, another mark scheme

1. Replace the student PDF. Confirm the question list is unchanged and the previous marks are gone before the new run.
2. Choose a different mark scheme. Confirm "Replace the mark scheme? The questions and any marks will be cleared." Cancel and confirm nothing was cleared.
3. Confirm the replacement. Confirm the old questions and marks are gone and a student cannot be marked until the new reading succeeds.

## Either key

1. Repeat one reading and one pass on the school key. Confirm the page matches the personal run, the school key is not on the device, and leaving the tool leaves no file and no marks in the account or in chat.
2. On the school key, a body that includes `prompt` or `apiKey` is refused and does not move the failure streak. A provider failure moves the streak by one. A reply the page does not keep does not.
3. Select a Grok key and add a PDF. Confirm "Pictures and files need an OpenAI key." and that the key stays on Grok.
4. On an OpenAI key, set the power level below every model that can read a file. Add a PDF. Confirm the attached-file question. Choose No. Confirm the level is unchanged and nothing is marked. Choose Yes on a second try and confirm the reading completes.

## The visit ends

1. Download the document, leave the tool, and open chat. Confirm the PDFs and the marks are not there, and the downloaded file still opens.
2. Sign out and sign in as another teacher on the same browser. Open the tool. Confirm the first teacher's mark scheme and marks are not there.

## Out of scope

Confirm Work Feedback, Exam Builder, the report card, and chat are unchanged. Confirm the tool does not accept two student PDFs at once, a photo, or a class set. Confirm the page does not show the hidden wording or the raw sheet as the way the teacher reads the paper.
