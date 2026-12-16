# Quickstart: Picture turns on the Responses API

Prove that a picture in the chat stays available for a later turn, including a follow-up that does not say "recreate" or "edit." No new test runner. Use the local app at `http://localhost:3000` with egress at `http://localhost:3001`.

The personal checks need a teacher with a personal OpenAI key. The school checks need a school OpenAI key selected. Leave the school failure count unchanged except where a provider call actually fails. Do not paste a provider key into the chat.

## Before

1. Sign in with the personal OpenAI key. Set the chat power level to Medium.
2. Apply `packages/db/sql/0011_conversation_response.sql` if the conversation columns are not there yet.
3. Use one PNG or JPEG whose subject is obvious, such as a blue kettle or a single person against a plain background.
4. The quiet info control is the existing "i" on a reply.

## Recreate, then a follow-up that does not name the operation

1. Open a new chat. Attach the known picture. Send "recreate this image but zoomed out".
2. Confirm the result is recognizable as that picture. An unrelated picture is a failure. Confirm the attached picture is still on the user message and the new picture is a separate message. Confirm the info control names a model. A partial picture may appear in the pending reply before the final one. Only the final picture remains after the turn.
3. Leave the chat and open it again. Confirm both pictures are still shown.
4. Send "use the same art style and outfits, but create a guest wearing those robes." Do not attach the picture again. Confirm the result still uses that picture's style and clothing. A picture that ignores the attached picture and the previous result is a failure.
5. Send "make the background blue", then "add a red hat", with no new attachment. Confirm each result is still the same subject, the background is blue, and the red hat is present on the last one.
6. In another new chat, attach the same picture and ask to change the background to blue. Confirm the background is blue and the subject is still recognizable.
7. If a change cannot be made, confirm the only sentence is "The picture could not be changed." and that no other picture appears.

## Recognize

1. In a new chat, attach the picture that shows a detail you do not type, such as a blue kettle. Ask what color the kettle is.
2. Confirm the written answer includes that color and the chat does not gain a new picture.
3. Attach a picture and send no other words. Confirm the result is a written reply, not a recreated picture.

## A new picture, and a missing one

1. In a chat with no picture, send "draw a cat". Confirm the result is a cat.
2. In a chat that already has the kettle picture, send "draw a cat" and do not refer to the kettle. Confirm the result is a cat and the kettle picture is unchanged.
3. Send "recreate this image" in a chat that has no picture. Confirm "There is no picture to use." and that no picture is made.

## Either key, and the power level

1. Select the school OpenAI key. In a new chat, attach the known picture and send "recreate this image". Confirm the result is recognizable and the key does not switch.
2. Send one follow-up that changes the picture and does not attach it again. Confirm the result starts from the picture just produced.
3. Ask what color the kettle is on that school key. Confirm the written answer uses the picture and no new picture is added.
4. Select a Grok key and ask to recreate an attached picture. Confirm "Pictures and files need an OpenAI key." and that no picture is made.
5. On an OpenAI key, set the power level below every model that can make a picture. Ask to recreate an attached picture. Confirm the question already used before a stronger level makes a picture. Choose No. Confirm the level is unchanged and no picture is made.
6. Send again and choose Yes. Confirm the result is recognizable as the attached picture.

## Out of scope

1. On the report card page, confirm there is no new picture result. A picture attached there still supports the written comment only.
2. Confirm spoken mode does not attach or change a picture.
