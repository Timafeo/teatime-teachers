# Data Model: AI Powered Grading

No database change. The mark scheme, the student work, the sheet, and the passes are one visit on the device. A usage row records the tool, the provider, the model, and token counts. It does not gain a column for papers or marks.

## Tool

| Field | Value |
| --- | --- |
| id | `ai-grading` |
| name | AI Powered Grading |
| href | `/tools/ai-grading` |

The id is added to `classroomTools`. It is not added to `packagedWorkflows`. School allowance, the closed page, and `personalOnly` stay the rules in `visibleClassroomTools`.

## Visit

One IndexedDB record for the signed-in user. The database is `teatime-grading`. The sessionStorage key `teatime-grading-open` holds that user id while this tab still owns the visit.

| Field | Meaning | Rule |
| --- | --- | --- |
| userId | Signed-in teacher | A load for a different teacher deletes the record. |
| markScheme | The mark-scheme PDF | One file. Name shown to the teacher. Bytes are a `data:application/pdf` URL within the existing size cap. |
| sheet | The locked blank sheet | Absent until a reading is kept. Replaced only by a new confirmed reading. |
| student | The current student PDF | One file, or absent. The same size and kind rules as the mark scheme. |
| passCount | How many passes the next run will make | Whole number from 1 to 5. Starts at 3. A change does not start a run. |
| passes | Kept passes for the current student | In the order they finished. Replacing the student, replacing the mark scheme, or starting again clears them. |
| choices | The pass chosen where numbers differ | Keys are sheet paths. Cleared with the passes. |

A refresh restores this record and does not continue a run. Navigating away, signing out, or closing the tab ends the visit. A downloaded Word document is not part of the record.

## Sheet

The shape from the spec. The blank sheet and every kept pass use it.

| Field | Blank sheet | Kept pass |
| --- | --- | --- |
| question | Label, 1 to 200 characters | The same label at the same path |
| max_score | Finite number, greater than 0, at most 1000 | The same number |
| score | `null` | Finite number from 0 through `max_score` |
| justification | `""` | 1 to 2000 characters after trim |
| sub_questions | Optional array of the same item | The same array, same order, same length |

An item may contain only those fields. The tree has at most 200 items and is at most 8 levels deep. The reading is not kept when `questions` is missing, empty, or breaks a blank-sheet rule. A pass is not kept when any path differs from the locked sheet except `score` and `justification`, or when those two are not filled as above.

A path is the index trail from the root, such as `0` or `0/1`. Comparison uses the path, not the label text, so two parts named "a" stay distinct.

## Pass

| Field | Meaning | Rule |
| --- | --- | --- |
| sheet | Filled copy of the locked sheet | Present only when the reply was kept. |
| model | Model that produced the reply | Shown only through the existing quiet info control. |

Passes do not store the reply that was rejected. They do not store another pass's marks inside the request. The earliest kept pass is index 0.

## Selection

An item is agreed when every kept pass has the same numeric `score` at that path. Justifications are not compared. `7` and `7.0` agree.

| Situation | Selected mark | Justification in the document |
| --- | --- | --- |
| Agreed, or only one kept pass | That score | The earliest kept pass |
| Numbers differ | The score from the pass the teacher picks | That same pass |
| No kept pass | None | No document |

The document stays unavailable until every path has a selection. The total adds `score` and `max_score` only for items whose `sub_questions` are missing or empty. A parent is not added on top of its parts. The total is not shown as a final mark before every differing path has a choice.

## Word document

A real `.docx` built on the device from the selection. It contains every label, maximum, selected mark, and selected justification, nested in sheet order, then the total. The download name is `ai-powered-grading.docx`. It is not a usage row, not a chat file, and not a second model reply.

## Usage event

The existing `usage_events` row.

| Field | Reading or pass |
| --- | --- |
| toolId | `ai-grading` |
| provider | The key's provider |
| model | The model that was called, or null when the call did not return one |
| inputTokens, outputTokens | Counts from the call, or null |
| status | `completed` when a reply text came back, including text the page does not keep. `failed` when the provider call itself failed |

No field stores the PDF, the sheet, the marks, or a justification. A personal run writes this through `POST /api/org/tools/usage`. A school run writes it on the server. One row per provider call.

## School request

Not stored. `phase` is `read` or `mark`. `read` carries the mark-scheme PDF only. `mark` carries both PDFs and the blank sheet. The sheet must pass the blank-sheet rules or the route refuses it before any provider call. The hidden wording is not a field on this request.
