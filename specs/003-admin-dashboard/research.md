# Research: Admin Dashboard

## Decision: Privilege is a column on the account

**Decision**: `users.privilege` is `teacher`, `school_manager`, or `teatime_admin`. It is not the existing organization membership role.

**Rationale**: The spec's three privileges are about the whole account. Membership only says which one school a person belongs to. A teacher and a school manager can both belong to that school. Only the school manager opens the school dashboard. Only the Teatime admin opens the full list.

**Alternatives considered**: Reusing `membership_role` (`owner`, `admin`, `teacher`) was rejected because those words are not the spec's privileges and they cannot name a Teatime admin who has no school.

## Decision: One school is a unique membership

**Decision**: `memberships.user_id` is unique. Subject and grade are nullable text on that membership. Empty means "not set." The school supplies the words. There is no built-in subject list.

**Rationale**: The spec limits a teacher to one school and wants subject and grade assignment inside that school.

**Alternatives considered**: A separate profile table was rejected because each teacher has at most one membership.

## Decision: The shared key choice is stored on the account

**Decision**: `users.key_choice` is `personal` or `organizational`, default `organizational`. The effective choice is organizational only when the stored choice is organizational, the school has a sealed key, and the school has a `school_plan` subscription with status `active`. Otherwise the tools use personal. The control on every tool reads and writes this one column.

**Rationale**: A browser-only setting would not follow the teacher to another tool on another device. The spec says one switch carries every tool.

**Alternatives considered**: One localStorage value per browser was rejected because the spec says the account follows, not the device. A separate choice per tool was rejected because the spec says that is one setting.

## Decision: Egress seals and opens the school key

**Decision**: `EGRESS_SEAL_SECRET` exists only in the egress process. `POST /seal` accepts the raw key over the private auth header and returns AES-GCM ciphertext and nonce. The web server stores those on a `connections` row with custody `school` and does not keep the raw key. `POST /complete` decrypts inside egress, calls OpenAI for one written completion, and returns the text and the model id. Both routes require header `x-egress-auth` matching `EGRESS_AUTH`.

**Rationale**: This is the smallest path that lets a school manager replace a key and lets a written run use it without putting the key back in the browser.

**Alternatives considered**: Encrypting the school key with the teacher's vault secret was rejected because then the teacher's device could open it. Giving the seal secret to Next was rejected because then the web server could open every school key.

## Decision: Three failures in a row live on the school

**Decision**: `organizations.org_key_fail_streak` increments when an organizational written run fails and resets to 0 when one succeeds. The flag shows when the streak is 3 or more. Personal failures do not change it.

**Rationale**: The spec's test is two failures with no flag, a third with a flag, and a success that clears it.

**Alternatives considered**: A time window was rejected because the spec's acceptance test is consecutive failures, not failures per hour.

## Decision: A named organizational tool is not the designer

**Decision**: A Teatime admin can add a tool that has only a name and a school. Assignment stores the school plus optional subject and grade. A null subject and a null grade mean the whole school. Teachers in the matching set see a page with the name and the sentence that the tool has no form yet. Private Area 3 tools are not a table in this feature, so they cannot appear in the assignment list.

**Rationale**: The assignment story has to be testable before the designer exists. The designer remains `specs/002-build-custom-tools` and is not built here. The product does not seed a sample tool.

**Alternatives considered**: Building the joke-tool designer now was rejected by the spec. Leaving assignment with no way to name a tool was rejected because the grade-7-science test could never be set up from the product.

## Decision: Organizational pictures and files wait

**Decision**: Organizational mode runs a written reply only. Chat does not start the browser router, a picture call, or a file call in that mode. The teacher sees a plain sentence if they asked for a picture or a file: those need the personal key for now. That refusal is not counted as an organizational-key failure.

**Rationale**: Moving image generation and the code interpreter behind egress would copy the whole personal chat path. The dashboard, the switch, the flag, and written runs are the feature. A fake file is forbidden.

**Alternatives considered**: Using the personal key in the browser while the switch says organizational was rejected because that would hide which key ran.

## Decision: Access active is not checkout

**Decision**: A Teatime admin can mark a school's organizational access active or paused. That writes `subscriptions.status` of `active` or `paused` for kind `school_plan`. No Stripe call is made.

**Rationale**: The spec says organizational mode is unavailable when the subscription is not active, and it also says not to add payment checkout.

**Alternatives considered**: Treating any sealed key as usable was rejected because a paused school would keep calling. Building Stripe Checkout was rejected by the spec.
