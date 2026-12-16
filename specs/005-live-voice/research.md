# Research: Live Voice

Sources reviewed on 2026-11-17:

- OpenAI GPT-Live WebRTC: `https://developers.openai.com/api/docs/guides/voice-webrtc`
- OpenAI GPT-Live WebSocket: `https://developers.openai.com/api/docs/guides/voice-websockets`
- OpenAI session handling: `https://developers.openai.com/api/docs/guides/live-conversations`
- Gemini Live WebSocket reference: `https://ai.google.dev/api/live`

## Decision: Use the provider's live session, not a recording pipeline

OpenAI GPT-Live is one session. The browser or server connects, both sides stream audio the whole time, transcripts arrive as deltas, and the caller can talk over the model. The documented browser path is WebRTC (`POST /v1/live/sessions` or `/v1/realtime/calls`, microphone and speech on media tracks, events on the `oai-events` data channel). The documented server path is a WebSocket to `wss://api.openai.com/v1/live/sessions`: authenticate with the API key, send `session.start`, wait for `session.started`, then stream audio both ways. Gemini Live is the same shape: a WebSocket, a setup message that names a live model, raw audio in both directions, barge-in, transcripts, and tool calls. Neither product is "record a clip, transcribe it, write a reply, then synthesize speech."

**Rationale**: A homemade listen-then-speak loop would not interrupt the model, would not keep one session, and would offer voice on keys whose selected level has no live model. The spec now forbids that substitute.

**Alternatives considered**: Whisper plus a text model plus `tts` was rejected. It is a different product from GPT-Live and Gemini Live, and those model names are not live-session models.

## Decision: Personal OpenAI uses the browser WebRTC session

The browser opens the provider session with the personal key. The SDP exchange goes to OpenAI, not to Teatime. Transcripts and tool events arrive on the data channel. The key is not posted to a Teatime route.

**Rationale**: A personal key must never reach the server. OpenAI's preferred unified interface puts the key on an application server, which this product cannot do for a personal key. The browser can still open the documented WebRTC session itself.

**Alternatives considered**: Minting an ephemeral OpenAI token on our server was rejected for a personal key, because creating that token requires sending the personal key to Teatime.

## Decision: A school OpenAI session is the documented server WebSocket, relayed by egress

Egress opens `wss://api.openai.com/v1/live/sessions` with the school key and sends `session.start` for a live model at the selected power level. The browser does not dial OpenAI and does not receive the school key. The web app checks the teacher, then egress gives the browser a one-time ticket. The browser opens a WebSocket to egress with that ticket. Egress relays audio and the session events (transcripts, interruption, tool calls) and closes the provider socket when the ticket socket closes. The shared egress secret stays between the web app and egress. Egress must be reachable by the browser for this socket only.

**Rationale**: OpenAI documents this WebSocket for a server that holds the API key. Relaying it keeps the school call inside egress. Next.js routes cannot accept the browser upgrade, and egress is already a plain Node server, so the socket terminates there.

**Alternatives considered**: Giving the browser an ephemeral OpenAI credential was rejected because the live audio would then leave egress. Keeping the school session as two HTTP routes was rejected because that is the recording pipeline, not GPT-Live.

## Decision: Gemini Live is the reference, not a new key

This product has OpenAI and Grok keys. It does not have a Gemini key. No Gemini socket is built. Grok has no live-session model in the capability map, so Speak stays hidden for a Grok key. A later Gemini key would use Gemini's Live WebSocket, not a recording pipeline.

**Rationale**: The user asked for the live feature those platforms offer. Adding Gemini, or imitating it on Grok, is outside the keys the product already has.

**Alternatives considered**: Treating Grok text models as able to speak was rejected.

## Decision: Live voice is one capability, and only at the selected level

Add a live-voice capability. Model ids that contain `realtime` or `gpt-live` have it. Whisper, transcribe, and `tts` models do not. The current power rule that marks every name containing `live` as low must not apply to these models, or `gpt-live-1` would be offered at Low. A mini live model is medium. Any other live model is high. Speak is rendered only when a model at the selected level, not a weaker or stronger level, has the capability. The school socket refuses a requested model that is not at that level. There is no consent question and no quiet step-down for voice.

**Rationale**: The teacher asked that voice not be offered when the selected level has no voice model. Stepping down or asking to step up would still be offering it.

**Alternatives considered**: Reusing the picture-and-file consent dialog was rejected for this feature. Treating text-to-speech as enough to show Speak was rejected because those models do not hold a live session.

## Decision: Form filling is a tool call inside the live session

The session instructions describe the tool, the fields, which are required, and which already have text. The model calls a tool to set a field and a tool to submit. The page applies a field change only when that field was empty, unless the teacher clearly said to change it. Submit runs only when every required field is non-empty, and then the page closes the session. The page does not invent a value the tool call did not contain.

**Rationale**: Both GPT-Live and Gemini Live already return tool calls on the same socket as the audio. A second text completion after each pause would leave the live session.

**Alternatives considered**: Waiting for a transcript and then calling the ordinary chat route for field JSON was rejected because that splits one live session into the recording pipeline.

## Decision: A form field changes only from what the teacher said

The listen result for a form is `{ updates, question, submit }`. An update may set a field only when that field was empty at the start of the turn, unless `replace` is true. The page still refuses `replace` when the transcript does not ask for a change. `submit` is honored only when every required field is non-empty after those updates. Otherwise the page shows and speaks the question, or "Say the missing part." if no question came back. Nothing is invented to fill a gap.

**Rationale**: The report-card example types the student name and talks through the rest. The name has to survive. Auto-submit is the spec, but an empty required field must hold it back.

**Alternatives considered**: Putting the raw transcript into the first empty field was rejected because the teacher would have to sort it. Submitting as soon as the model says so, without rechecking required fields, was rejected because a wrong `submit` would run the tool on a blank.

## Decision: The sound is not stored, and the words follow today's save rules

Chat saves the transcript and the written reply as normal text messages, with the text model's name on the assistant message. Reopening the chat shows those words and has no audio control. A form does not save the voice turn. After submit, the report-card comment and the custom-tool result stay on the page for this visit, as they do today. Usage rows record the teacher, the tool, the provider, the listen or speak model, and token counts only when the provider reports them. They do not record the recording, the transcript, or the reply.

**Rationale**: Chat is already kept. Student work on a tool is not, unless the teacher saves it later. The constitution forbids prompt and output text in a usage row, and the sound is a prompt.

**Alternatives considered**: Saving the recording on the message was rejected because the spec says the sound is not kept. Skipping the usage row was rejected because a school turn spends the school key.

## Decision: One school live session changes the failure flag once

Opening the provider socket and being unable to start the session counts as one failure. A session that starts and then drops because the provider fails also counts as one, not once per audio frame. Hiding Speak, a missing microphone, and closing the session from Stop do not change the streak. A session that produces a transcript or spoken audio and then closes cleanly sets the streak to 0.

**Rationale**: The flag means the school key failed three times in a row. One conversation is one attempt.

**Alternatives considered**: Counting every relay error as its own failure was rejected because a noisy socket would raise the flag during a single conversation.

## Decision: A spoken picture or file request uses today's chat path beside the live session

The live session keeps speaking. When a finished user transcript asks for a picture or a file, the page runs the same chat path a typed message uses and shows the result. It does not read that result aloud through a separate speech model. A key that cannot make a picture or a file shows the same plain sentence a typed message shows, and voice does not switch keys.

**Rationale**: The spec says a spoken picture or file request follows the typed rules. The live model is not the picture or file model.

**Alternatives considered**: Ignoring pictures and files during voice was rejected because the spec includes them. Teaching the live model to draw inside the socket was rejected because this app already has one picture path and one file path.
