# Quickstart: Choose Power Level

Browser validation for the power level, the chat router, and the consent dialog. Use the local app at `http://localhost:3000` and the test account named in `.env.testing`. Do not paste the provider key into chat or into this file.

## Setup

1. Start Postgres with Docker Compose from the repo root.
2. Start the web app with `npm run dev` in `apps/web`.
3. Sign in. Confirm the vault is open so chat and the report-card form can call the provider.
4. Open chat and the report-card form once so each tool has loaded its saved level.

## Power choice

1. On a tool that has never been set in this browser, confirm the selected choice is Medium and no model name is on the page.
2. Set chat to High and the report-card form to Low. Leave both and open them again. Each shows its own choice.
3. Change only chat. Confirm the report-card form is still Low.

## One send

1. On chat, confirm there is one Send action and no picture or file button.
2. Send `Reply with only the word ready.` Confirm a written reply appears, with an info control that stays quiet until hover or focus and then names the model that wrote it.
3. Send `Make a picture of a cat.` Confirm a picture comes back from that send.
4. Send `Write a two-sentence warm-up and put it in a document.` Confirm both a written reply and a real file download.
5. Send `Make a picture of a cat and a one-page handout.` Confirm both a picture and a real file.
6. On the report-card form, generate a comment. Confirm it stays a written comment.

## Quiet step-down and consent

These need a level whose models cannot do the requested part. Image generation is the practical case: set chat to a level that has no image model at that level or below, while a stronger level does.

1. Set chat to that lower level and send `Make a picture of a cat.`
2. Confirm one dialog appears before any picture. The body asks to increase the level for image generation and does not name a model.
3. Choose No. Confirm the saved level is unchanged and no picture appears.
4. Send `Write one sentence about cats and make a picture of a cat.`
5. Confirm the dialog also offers `No, but continue request without those parts`.
6. Choose that third option. Confirm the sentence appears, the picture does not, and the saved level is unchanged.
7. Send `Make a picture of a cat` again and choose Yes. Confirm the selector moves to the weakest level that can make a picture and the picture appears.

## Router failures

These are checked by the decision parser in `packages/client-ai`, then by one browser send if a Low model is available.

1. A decision with `understood` false produces a written reply and does not request another decision.
2. A decision that is not the schema is requested again, and the third failure produces a written reply with no message about the attempts.
3. The resulting reply uses the chat tool's saved level and its own info control. The routing model is not shown.

## Reload

Reload the conversation from step "One send". Confirm each new assistant message still has its info control, and older messages that have no stored model do not.
