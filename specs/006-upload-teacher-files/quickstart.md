# Quickstart: Upload Teacher Files

Prove the attach control in chat and on a tool page. No new test runner. Use the local app at `http://localhost:3000` with egress at `http://localhost:3001`.

## Before

1. Sign in as a teacher who has a personal OpenAI key, and as a teacher whose school key is selected.
2. Have one short `.txt` or `.docx` that names a story, one PNG, one PDF or `.xlsx` if you want the extra kind, and one file of a kind the page should refuse, such as a `.zip`.
3. Set the chat and report card power level to Medium before the happy path. The quiet info control is the existing "i" on a reply.

## Chat keeps the file

1. Open a chat on the personal OpenAI key. Attach the story file. Confirm the name is shown.
2. Ask for a three-question quiz on that story and send.
3. Confirm the questions use a detail from the file, the message shows the file name, and the reply's info control names the model that wrote it.
4. Leave the chat and open it again. Confirm the name is still there and the file downloads.
5. Attach a file, remove it, and send other words. Confirm the reply does not use the removed file.

## A tool page uses the file once

1. On the report card page, type the student name "Amina", leave a required field empty, and attach the story file. Confirm the page still asks for the empty field and does not fill it from the file.
2. Fill the required fields, keep the file, and produce the comment. Confirm the comment uses a detail from the file and the name stays "Amina".
3. Leave the page and open chat. Confirm the file is not in a chat.
4. Repeat the attach and the result on a saved custom tool. Confirm it is the same control.

## Refusals

1. Attach a `.zip`. Confirm "That kind of file cannot be attached." and that the typed text is still there.
2. Attach a file larger than a chat can already keep. Confirm "That file is too large to keep."
3. Attach five accepted files, then a sixth. Confirm "You can attach up to five files." and that the first five remain.
4. Attach two files that share a name. Confirm both are listed and the labels differ.

## Either key, and the power level

1. With the school OpenAI key selected, attach one accepted file in chat and confirm a reply that uses it. Confirm the key does not switch.
2. Repeat one report card run on that school key. Confirm the comment uses the file and the page does not keep the file after you leave.
3. Select a Grok key, attach a file, and send. Confirm "Pictures and files need an OpenAI key." and that nothing is written as if the file had been read.
4. On an OpenAI key, set the power level below every model that can read files. Attach a file and send. Confirm the question about using an attached file. Choose No. Confirm the level is unchanged, the file is still attached, and no reply used it.
5. Send again and choose Yes. Confirm the reply uses the file and the saved level is the one that can read it.

## Out of scope

Confirm there is no attach control on the tool designer, the try page, a school tool with no form, or the Speak button. Confirm a spoken session does not upload a pending file. A typed send still includes files that are already attached.
