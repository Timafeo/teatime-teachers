# Data Model: Run Tool Steps

No database change. The step list is code for a packaged tool and saved tool fields for a custom tool. A private reply is not a row.

## Tool step

A step is one writing request inside a tool.

| Field | Meaning | Rule |
| --- | --- | --- |
| id | Stable name of the step inside that tool | Unique within the tool. Not shown as the result. |
| notice | Short line the teacher sees while this step is underway or after it finishes | Plain language. Not the hidden wording. Not a private reply. |
| show | Whether the teacher reads this reply | The path that runs has one shown step, and it is last on that path. A tool may contain more than one shown step when only one of them is chosen. |
| role | Hidden role for this writing step | Not shown. A custom tool's saved instruction fills this. |
| request | Hidden request for this writing step | May name answer fields and any earlier reply by id. A reply that did not run is blank. The routing line is removed before a reply is inserted or shown. |
| ceiling | Optional cap at or below the teacher's power level | The call uses the quieter of the two. It cannot raise the teacher's level. |
| choice | Optional closed map from a reply token to a step id | Absent on a step that does not pick the next step. |

The report card sequence checks the required answers, then decides on `curriculum`. Empty `curriculum` shows "Skipping the course check (none provided)." and runs `comment-notes`. Present `curriculum` shows "Checking the notes against the course", runs `relate`, and that reply ends with `choice: course` or `choice: notes`, which selects `comment-course` or `comment-notes`. The comment notice is "Writing the family comment", and the sequence ends with "Completed!". EAL Adjuster, Assessment Generator, Content Generator, and a custom tool have one writing step, `write`, then "Completed!". Their working notices are "Rewriting the text", "Writing the questions", "Writing the class text", and "Writing the result".

A custom tool's wording is the saved instruction. The answer block is the saved field labels and the values the teacher typed. The school route reads the instruction and the labels from the saved tool at the time of the submission.

## Tool answers

The teacher's form values for one submission. Keys are the field ids the form already uses. Values are strings.

| Tool | Keys |
| --- | --- |
| Report card | `studentName`, `positives`, `improvements`, `curriculum`, `length` |
| EAL Adjuster | `level`, `text`, `keep` |
| Assessment Generator | `grade`, `count`, `content` |
| Content Generator | `grade`, `kind`, `length`, `topic`, `extra` |
| Custom tool | One key per saved field id |

`keep` is the words the teacher marked, joined into one string. An empty optional value is allowed. A missing required value does not start a run. Each value is at most 8,000 characters, and the whole answer map is at most 12,000 characters, matching the existing prompt cap.

## Run

A run is the in-memory walk of one submission. It is not stored.

| State | Meaning |
| --- | --- |
| Choosing | The power level is resolved. No provider call has been made. A stronger level can still be declined here. |
| Stepping | The current step runs to completion. Its notice is underway. Finished notices stay on the trail. The reply is held only to feed or choose the next step. |
| Streaming | The chosen visible step is streaming to the page. Its notice is underway. |
| Done | The visible reply is on the page. The trail may remain. Private replies are dropped. |
| Stopped | A step failed, a choice was invalid, the eight-call stop was hit, the teacher declined a stronger level, or the submission was refused. Later steps do not run. The failed notice is not marked finished. Private replies are dropped. |

Leaving the page drops Done and Stopped with it. Nothing is written except usage rows for provider calls that were made.

## Usage row

The existing `usage_events` row. One row per provider call.

| Column | Rule for this feature |
| --- | --- |
| toolId | Packaged tool id, or the custom tool id |
| provider | The provider that was called |
| model | The model that was chosen for the run |
| inputTokens, outputTokens | Counts when the provider returned them, otherwise empty |
| status | `completed` when that call returned text, `failed` when that call did not |
| organizationId | Set only by the school runner, for a call that runner made |

The row has nowhere to put step wording, answers, a private reply, or the visible result, and the writers must not fold that text into another column.

## School failure streak

The existing organization counter.

| Event | Change |
| --- | --- |
| Visible result arrives | Set to 0 |
| A provider call was made and the visible result did not arrive | Add 1, once for the submission |
| Refused wording, missing answer, blocked tool, unknown tool, skipped step, invalid choice, or declined stronger level | No change |
