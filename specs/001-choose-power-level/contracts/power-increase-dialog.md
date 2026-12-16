# Power Increase Dialog

Shown after the parts of a request are known and before any of those parts are generated. One dialog covers every blocked part in that request. It does not name a model or the level it would move to.

## When it appears

- At least one requested part cannot be done at the saved level or at any lower level.
- Every blocked part can be done at some stronger level. If any blocked part can be done at no level, this dialog's Yes choice is not offered. The impossible path in [data-model.md](../data-model.md) is used instead.

## Body

`It looks like you're requesting [kind of work], but this is not available at the selected power level. Should we increase the level?`

`[kind of work]` is one or more of these phrases, in this order, joined with "and":

| Part | Phrase |
| --- | --- |
| picture | image generation |
| file | file generation |
| reply | a written reply |

## Choices

| Choice | Shown | Result |
| --- | --- | --- |
| Yes | When every blocked part has a stronger level that can do it | Save the weakest level that can do all blocked parts. Run every requested part at that level. |
| No | Always on this dialog | Leave the saved level unchanged. Generate nothing. |
| No, but continue request without those parts | Only when at least one requested part can already be done at the saved level or below | Leave the saved level unchanged. Generate only those parts. |

The report-card form has a single written part, so its dialog has Yes and No only.

## While it is open

The power picker and Send stay disabled. Closing the dialog with the window's dismiss control is the same as No.
