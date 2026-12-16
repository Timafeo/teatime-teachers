# Contract: Shared key choice

## Options

A teacher sees one saved choice for the whole account. Each option is one provider and one source:

- `OpenAI (personal)` when the teacher has a personal OpenAI key
- `OpenAI ({school name})` when the teacher belongs to a school whose organizational access is active and that school has an OpenAI key
- `Grok (personal)` and `Grok ({school name})` on the same rules

A teacher who belongs to no school never sees a school option. A school key that is not saved, or a school whose access is paused, is not an option.

The control is a single list. It is omitted when fewer than two options can be used. The tool then uses the only available key and does not ask.

## Saving

`PATCH /api/account/key-choice`

Body: `{ "choice": "openai:personal" }`

`choice` is `{provider}:{personal|school}` for a provider the product knows. The body must not contain `apiKey`, `password`, `vaultSecret`, or `schoolKey`.

The choice is saved only when it is one of the teacher's current options. The same saved choice is what every tool starts from. A tool that cannot use the saved choice uses another available key for that tool.

## Running

A personal choice opens that provider's key in the browser. A school choice sends the written request through egress, which opens that school's key for that provider. The key is not returned to the browser.
