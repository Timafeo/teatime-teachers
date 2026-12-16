# Contract: Live Voice

Voice is the provider's live session. The page does not record a clip, transcribe it, and read a reply aloud.

Speak is shown only when the selected power level has a model with the live-voice capability. A model id containing `realtime` or `gpt-live` has that capability. Whisper, transcribe, and `tts` models do not. A weaker or stronger level is not consulted. Grok has no such model, so Speak stays hidden.

The teacher page never sends a key. A personal session is OpenAI WebRTC from the browser to OpenAI, with the personal key. A school session is OpenAI's server WebSocket, opened by egress. Text and audio may cross the ticket socket. The school key may not. The sound is not stored.

## Personal session

The browser creates a WebRTC peer connection, sends microphone audio, plays the returned speech, and reads transcripts and tool calls on the `oai-events` data channel. It exchanges the session description with OpenAI, not with Teatime. The model is one live-voice model at the selected power level. The page closes the peer connection on Stop, on submit, and when leaving the page.

## School ticket

`POST /api/org/voice/session`

The teacher is signed in and can use that school key. The body rejects `apiKey`, `password`, `vaultSecret`, and `schoolKey`.

```json
{
  "provider": "openai",
  "level": "medium",
  "toolId": "chat",
  "form": {
    "name": "Report Card Comment Generator",
    "fields": [{ "id": "positives", "label": "What is going well", "required": false, "value": "" }]
  }
}
```

`toolId` is `chat`, `report-card`, or `custom:` plus the tool id. `form` is present only for a tool form. At most 12 fields. Each current value is at most 4,000 characters.

Response `200`: `{ "ticket": "...", "url": "ws://localhost:3001/voice" }`

The ticket is random, expires in about a minute if unused, and is bound to that teacher, level, and tool. It is not the school key and not the egress shared secret.

`400` when the selected level has no live-voice model: the page should already have hidden Speak. This refusal does not change the streak. Provider `grok` uses that same refusal. `502` when egress cannot open the provider session: "Voice could not start." That failure counts once.

## School socket

The browser connects to `url` and sends the ticket as the first message. Egress then connects to `wss://api.openai.com/v1/live/sessions` with the school key, sends `session.start` for the chosen live model, and waits for `session.started`. After that it relays:

- microphone audio from the browser to the provider
- provider audio back to the browser
- input and output transcript deltas
- an interruption, which tells the browser to empty its playback queue
- tool calls that set a field or submit the form

Egress closes the provider socket when the browser socket closes. It does not log the key, the ticket, or the audio.

A field tool call is applied only when that field was empty at the start of the session, unless the teacher clearly said to change it. A submit tool call submits only when every required field is non-empty, and the page then closes the socket.

## Streak

One school session changes `organizations.org_key_fail_streak` once. Failure to open, or a provider drop after open, adds 1. A session that spoke or transcribed and then closed cleanly sets it to 0. Hiding Speak and a microphone refusal do not call the streak route.

## Page rules

- Spoken mode is one continuous session. Stop ends it. The choice is not saved.
- Talking during playback is an interruption inside the session, not a local mute of a finished clip.
- A finished chat transcript that asks for a picture or a file uses the existing typed path. The picture or file is shown. Voice does not switch keys to produce it.
- The quiet info control names the live model that spoke a reply or wrote a tool result. A filled field has no model name.
