# Quickstart: School Chat Pictures and Files

Confirm a school OpenAI chat can return a picture and a real file, the school key never appears, and a school Grok chat still refuses both. No new database script is required.

## Before starting

1. `docker compose up -d`, then `npm run dev` and `npm run dev:egress`.
2. North Test School is active and already has a school OpenAI key. Do not paste that key into the chat or the page.
3. Sign in as `teacher@teatime.test` / `teacher-pass-1`. In the key button, select OpenAI for North Test School.

## Picture

1. Open a new chat. Leave the power level at Medium.
2. Send `Draw a simple picture of a frog on a lily pad.`
3. A picture appears from the same Send control. There is no picture button.
4. Refresh the conversation. The picture is still there.
5. The page, the conversation, and any error do not show the school key.
6. Hover the info control on the picture. It names a model. The name is not shown otherwise.

## File

1. In the same kind of chat, send `Write a one-page warm-up about frogs and put it in a document.`
2. A file can be downloaded. Open it and confirm it is a document, not the chat text renamed as one.
3. Refresh. The file can still be downloaded.

## Mixed message

1. Send `Write two sentences about frogs, draw a frog, and put the sentences in a document.`
2. The sentences can appear before the picture and the file are finished.
3. All three parts are present. Send `Draw a frog` and confirm that result does not add an extra document.

## Power

1. Set the chat level to one that cannot make a picture while a stronger level can.
2. Ask for a picture. The existing question appears and does not name a model or the destination level.
3. Choose No. The level stays, and no picture is added. The school failure flag does not change.
4. Ask again and choose Yes. The picture appears, and the saved level moves only as far as needed.

## Grok

1. If the school has no Grok key, skip this check.
2. Select the school Grok key and ask for a picture.
3. The page says pictures and files need an OpenAI key. Nothing is generated. The failure flag does not change, and the school OpenAI key is not used instead.

## Failure flag

1. Sign in as `manager@teatime.test` / `school-pass-1` and confirm the school page does not show the failure flag before the test.
2. As the teacher, cause two school picture attempts that the provider rejects. The flag stays off.
3. Cause a third. The school page says "The organizational key is failing." and does not show the key.
4. Complete one school picture. The flag clears.

Do not leave the flag raised. Sign back in as `max@teatime.test` / `local-pass-1` when the checks are done.

## Usage

After a completed school picture, a usage row exists for tool `chat`, provider `openai`, with a model and a completed status. The row has no request text, picture, or key. The part decision before the picture does not add a row.
