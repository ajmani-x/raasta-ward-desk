# Raasta · Ward flood inspection desk

A voice-first civic services prototype for India. A resident describes a crossing, an officer simulates its loss, and a field worker confirms what they saw. One shared SQLite ledger keeps timestamps and findings for the next shift. Team **MergeConflict**, Scaler × Wispr Flow Round 2.

## Run it
From the directory containing this README, run **`docker compose up --build`**. Open **http://localhost:8765**. Subsequent starts use `docker compose up`. No account, API keys, .env file, map tile service, or npm installation is required. The first Docker build needs internet for the base image. Stop with `docker compose down`; the named volume retains records.

For speech in a browser with Web Speech recognition, select **Resident line → Speak a reply**, grant microphone permission, then speak. Browser dictation may use the browser vendor's network service. The web app uses device speech synthesis for read-back. Desktop Chrome with an installed English or Hindi voice is a good starting point.

**Local CPU transcription:** run `docker compose --profile speech up --build`. The optional worker downloads a pinned multilingual faster-whisper small model on first start (about 0.5 GB) and caches it in a named volume. Check `curl http://localhost:8765/api/speech/status` for `available: true`, then reload the page. Tap **Speak**, then **Stop recording** after each turn. Clips are capped at 25 seconds in the UI and decoded in memory by the worker. No speech API key is needed. For an air-gapped drill, prepopulate the model cache first. If a download or recognition fails, the standard app still starts. The text input accepts device dictation, Wispr Flow output, or typed replies; the two bundled samples play real audio and use **known example transcripts**.

## Two-minute judge journey
1. Open **Resident line**. Say “Two bikes crossed by the milk booth. A van turned back.” Answer “School Bridge”, then “ten minutes ago”. During read-back say “Actually, the market one”. Confirm. The ledger contains one report with the original observations.
2. In **Ward desk**, ask “What if Market Bridge closes?” Bazaar Lane retains access via Station Road. Ask the same about **School Bridge**. Lotus Lane and Tank Street lose access to both clinics. Restore the baseline at any time.
3. Say “Assign School Bridge for inspection”. Open **Field checks**, dictate “I saw a van cross at eleven”, hear the read-back, then confirm. Refresh. The report and dated field finding remain separate.
4. For Hindi, select **हिन्दी / Hinglish** and say “दूध के बूथ के पास एक वैन वापस मुड़ गई।” Reply “स्कूल के पास”, “दस मिनट पहले”, then “हाँ”. For an unknown location, say “पता नहीं”. Transcription quality varies with device, noise, model and accent. A mixed utterance is kept as heard; critical slots are read back.

### Share a drill
The gear menu copies a unique room link and controls spoken replies and reset. Open that same link on another device connected to the same server. Replace localhost with the host's reachable name when sharing across devices; use **HTTPS** for remote microphone access. Each browser otherwise receives a separate fictional drill room. Reset affects only the selected room. Roles are deliberately switchable for evaluation. Anyone with the room URL can read and edit that room. Use fictional observations only.

## Architecture
- Python standard library HTTP service, parameterised SQLite transactions and WAL storage. Report IDs make confirm retries idempotent. A unique index prevents duplicate active assignments at a crossing. A second worker cannot overwrite a closed finding.
- `ward.py` contains the actual two-way road graph. The simulator compares baseline and closure reachability for each residential street using breadth-first search. Reports alone never close a road. All locations are illustrative.
- Browser ES modules implement conversation state, voice recording, map, desk and field views. Server-side storage is authoritative; clients poll every four seconds. No analytics, paid LLM, external tiles, or embedded credentials.
- Browser recognition / optional local ASR create transcripts. A small deterministic vocabulary handles mapped landmarks and command words. Raw observations are kept verbatim; a returning van does not establish why it turned back. This is a ward drill, not a live emergency routing service.

## Configuration
| Variable | Default | Purpose |
| --- | --- | --- |
| RAASTA_PORT | 8765 | Host port published by Compose |
| PORT | 8765 | Python HTTP listener inside app / native launch |
| RAASTA_DB | data/raasta.sqlite (native), /app/data/raasta.sqlite (container) | Persistent room ledger |
| SPEECH_URL | http://speech:8091 in Compose, empty natively | Optional private transcription endpoint |
| WHISPER_MODEL | Systran/faster-whisper-small | Worker model ID or preloaded path |
| WHISPER_CACHE | /models | Worker cache |
| SPEECH_BIND / SPEECH_PORT | 0.0.0.0 / 8091 | Private worker listener |
| BASE_URL | http://127.0.0.1:8765 | Smoke test target |
No required secrets. For the optional worker, override worker-specific variables under its Compose environment if needed.

## Software factory and verification
Run `make test` with Python 3.10+ and Node 22+. Run `make up` then `make smoke` to test the exposed service. GitHub Actions repeats these gates on clean checkouts. The native equivalent is `python3 server.py`. See [plan.md](plan.md) for acceptance evidence. Each fresh evaluation room starts empty.

## Submission media
- [Pitch deck PDF](submission/Raasta-pitch.pdf) · [editable slides](submission/Raasta-pitch.pptx)
- [Recorded walkthrough MP4](submission/Raasta-walkthrough.mp4) · [English captions](submission/Raasta-walkthrough.en.srt)

The film routes prerecorded spoken turns through Chrome's microphone and the local recognizer, then records the running app. No accuracy, adoption or field impact statistics are claimed. The pitch's expansion and drill targets are proposals.
