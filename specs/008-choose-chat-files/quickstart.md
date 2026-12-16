# Quickstart: Choose Chat Files

Prove that a later student paper is graded from the mark scheme and that paper, while earlier student papers stay in the chat and are not sent again. No new test runner. Use the local app at `http://localhost:3000` with egress at `http://localhost:3001`.

The personal checks need a teacher with a personal OpenAI key. The school check needs a school OpenAI key selected. Leave the school failure count unchanged except where a file read actually fails. Do not paste a provider key into the chat.

## Before

1. Sign in with the personal OpenAI key. Set the chat power level to Medium.
2. Apply `packages/db/sql/0012_file_label.sql` if the label column is not there yet.
3. Use one mark scheme and three different student papers. The papers should not be the same file renamed. PDF is the case that needs a first read. A Word file or a text file should not need that file upload to be labeled.

## First grade

1. Open a new chat. Attach the mark scheme and the first student paper. Ask for a grade.
2. Confirm a grade arrives, both files remain on the teacher's message, and the description is nowhere the teacher can read: not in a message, beside the file, in a control, or in the reply.
3. Leave the chat and open it again. Confirm both files are still there.

## The next paper

1. Attach only the second student paper. Ask for a grade. Do not attach the mark scheme or the first paper.
2. Confirm the grade follows the mark scheme and does not treat the first student's answers or score as this student's.
3. Confirm the first paper is still on its earlier message and was not required as an attachment on this send.

## A longer run

1. Attach the third student paper and ask for a grade.
2. Confirm this grade still follows the mark scheme and the third paper, and does not take on the second paper as if it were part of the third.
3. Ask, in words, to compare the third paper with the second. Confirm the reply can use the second paper for that comparison.

## Either key

1. Select the school OpenAI key. Repeat the second-paper grade in a new chat. Confirm the key does not switch and the first student paper is not needed on the later send.
2. Select a Grok key, attach a file, and ask for a grade. Confirm "Pictures and files need an OpenAI key." and that no description message appears.

## Out of scope

1. Recreate a picture in a chat. Confirm this file choice does not change which picture is used.
2. On the report card page, confirm there is no new file description.
