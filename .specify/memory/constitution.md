# Teatime Teachers Constitution

## Core Principles

### I. Teachers come first

The product is for teachers who are not assumed to be technical. Interface
copy MUST use plain language. A security consequence that a teacher will
meet, including a password reset that cannot recover saved API keys, MUST
be explained before the teacher relies on it. That reset behavior is a
security feature. Student work MUST stay ephemeral unless the teacher
explicitly saves it.

### II. A personal key never leaves the browser

A teacher who brings their own API key calls the provider from their own
browser. The browser MUST derive two secrets from the one typed password
before any network request: a login verifier, which is sent to the server,
and a vault secret, which is not. The two derivations MUST use different
salts. The server MUST be unable to decrypt a personal key. The server
MUST reject any request body that contains an API key, a password, or a
vault secret. The remembered unlock on a device MUST be stored per user.

### III. A school key never reaches a teacher device

A school subscription uses one institutional key on the server. School
calls MUST go through the egress worker. That worker is the only process
that may hold the school key secret, and only while the subscription is
active. The school key MUST NOT be sent to a browser. Hosted billing uses
the existing Stripe business account: a school subscription, plus an
optional teacher donation of an amount the teacher chooses, including
zero. A self-hosted run MUST have billing off and MUST NOT contain the
Stripe secret.

### IV. Capabilities choose the model

Each provider MUST declare which of its models have which capabilities.
A provider's model list MUST NOT be treated as that declaration. A feature
MUST ask for the capability it needs and MUST call a model that has it.
The teacher chooses a power level, not a model name. The product MUST use
a model at that level when one has the capability. When none does, it MUST
use the strongest weaker level that does, and it MUST NOT announce the
substitution. It MUST NOT use a stronger level than the teacher chose
without the teacher's consent. When no model at the chosen level or below
has the capability, the product MUST ask for that consent before using a
stronger level. Without consent, it MUST stop and say so in plain language,
without naming a model. Live voice is the exception: Speak MUST stay
hidden unless the selected power level itself has a live-voice model.
The product MUST NOT step down, and MUST NOT ask to raise the level, in
order to offer it. The assignment of models to levels MUST be data
that can be revised without showing those names in the teacher-facing
choices.
Each generated response MUST name the model that produced it only through
a small info control that stays quiet until the teacher hovers or focuses
it. A generated file MUST be the real file. Chat text MUST NOT be saved or
offered as a Word document or other file.

### V. One app, hosted or self-hosted

The same application MUST be runnable by a school with Docker Compose.
The intended license is Apache-2.0. Production hosting is one VPS.
Postgres MUST NOT be published on the public network, and the database
volume MUST be backed up. The product MUST NOT depend on Firebase.

## Product Goals and Feature Boundary

The goal is free teacher tools, with a paid school path that shares one
institutional key without exposing it. Accounts, encrypted keys, bots,
and chats are stored. Usage events MUST record who used which tool and
provider, and token counts. Usage events MUST NOT store prompt or output
text.

The teacher-facing product has three areas:

- Area 1 is packaged classroom tools. The Report Card Comment Generator
  is the first. Further tools are added only when their brief exists.
- Area 2 is chat. A teacher can start a chatbot or continue an old
  conversation. The chatbot can generate images and files when a model
  on the teacher's key has that capability. The teacher can also start
  a spoken mode in that chat and hear the reply.
- Area 3 stays empty until its brief arrives. The product MUST NOT invent
  tools for it.

Spoken mode is part of chat and of a tool form that already asks for
fields. It is one live session with the provider, not a recording that is
transcribed and then read aloud. It is offered only when the selected
power level has a live-voice model. The words of a chat are kept. The
sound is not. A form fills empty fields from what the teacher says and
can submit itself when the required fields are filled. The detail of that
behavior can be elaborated in its specification.

The Chrome extension is a companion and a behavior reference. Its code
MUST NOT be ported as the site runtime, and its old authentication MUST
NOT be copied. The AI Services plugin is the reference for how providers,
calls, and model capabilities are separated. Its code MUST NOT be ported.

These items are recognized and MUST NOT be built ahead of the sequence
below:

- The admin dashboard comes after the current teacher-facing work.
- After that dashboard, a backend job may, about every few days, use
  Teatime's own provider keys to refresh the OpenAI model list and ask
  which models have which capabilities. Until then, capability assignment
  stays an explicit map maintained with the provider.
- School organizations, the egress call path, the subscription gate, and
  Stripe remain after the teacher-facing foundation.
- Password-reset email, group chat, a reasoning picker, and the
  extension port onto the shared client are later work.

## How Changes Are Made

New feature work starts from this constitution, then a specification, a
plan, and tasks. A change MUST stay inside the feature boundary above.
Plans MUST reuse the existing boundaries: the browser holds personal
keys, the web app does not decrypt them, and only the egress worker can
decrypt a school key. User-visible web changes MUST be exercised in a
browser before they are called done. A real provider key MUST NOT be
pasted into chat or committed. Local testing uses the gitignored
`.env.testing` file.

## Governance

This constitution supersedes conflicting practice. An amendment MUST be
written into this file, MUST state what changed, and MUST be accepted by
the project owner before later specs rely on it. Versioning follows
semantic versions: a redefinition or removal of a principle is MAJOR, a
new principle or a material expansion is MINOR, and a clarification is
PATCH. Specs, plans, and implementation reviews MUST check compliance.
A change that sends a personal key to the server, presents chat text as
a file, stores prompt content in a usage event, or invents Area 3 tools
is non-compliant.

**Version**: 2.2.0 | **Ratified**: 2026-11-15 | **Last Amended**: 2026-11-21
