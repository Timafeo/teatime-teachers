# Quickstart: Live Voice

Confirm a teacher gets a live spoken session, not a clip that is transcribed and read aloud, and that Speak is missing when the selected power level has no live model. No new database script is required.

Do not paste the school key or a personal key into the page, the chat, or this file. A personal session must talk to the provider from the browser. A school session must open the provider socket only inside egress.

## Setup

1. Web app at `http://localhost:3000` and egress at `http://localhost:3001`.
2. Sign in as `teacher@teatime.test`. That account has the North Test School OpenAI key and no personal key.
3. Confirm the corner key says OpenAI (North Test School).
4. Allow the microphone when the browser asks.

## Spoken chat

1. Open a chat. Set the power level to one with no live model and confirm Speak is absent. Set it back to a level that has one and press Speak.
2. Say "Give me a one-sentence warm-up about frogs."
3. Confirm a spoken reply plays and the same words appear in the conversation while the session is still open.
4. While a later reply is playing, start talking. Confirm the reply stops and the new speech is answered inside the same session.
5. Press Stop. Type a message and confirm the chat still sends it.
6. Reload the chat. Confirm the spoken words are still there and nothing offers to play the old sound.
7. Confirm the page, the conversation, and any error do not show the school key.

## Report card

1. Open Report Card Comment Generator. Type the student name `Amina` and leave the other boxes empty.
2. Press Speak. Say that Amina explains her thinking clearly and helps classmates start, and that she still rushes the last question. Pause.
3. Confirm the name stays `Amina` and the other notes appear in the matching boxes.
4. Confirm the form submits without pressing Write comment, a comment appears, and Speak is no longer listening.
5. Confirm the comment uses those notes and does not add a grade or an award that was not said.
6. Start Speak again, say only "hello," and press Stop before the form has a new required note. Confirm the boxes stay as they are and the form does not submit again.

## A tool the teacher made

The teacher account has no saved tool. Sign in as `manager@teatime.test`, choose the North Test School key, open CS Joke Generator, and press Speak. Say a topic. Confirm the topic box fills and the form submits. Press Stop on a later turn before it has a topic and confirm it does not submit.

## A key that cannot speak

If a Grok key is selected, confirm Speak is absent on chat and on the report-card form. The corner key does not change. Skip this step when no Grok key is saved.

## Failure flag

Do not force three real failures unless the streak can be cleared afterward. A successful school turn leaves `organizations.org_key_fail_streak` at 0. The school page must not say the organizational key is failing.

## Done

Sign back in as `max@teatime.test`. Leave the failure flag cleared.
