# Raasta · Round 2 plan and verification
Team MergeConflict. Submission deadline from dashboard: 30 Nov 2026, 23:59 IST.

| Workstream | Status | Evidence |
| --- | --- | --- |
| Brief and scope | Complete | Public infrastructure and civic services; one real voice journey. Isolated source tree from unrelated coursework. |
| Resident reporting | Complete | Hindi, English, Hinglish slot handling. Ask about missing landmarks and time, correct and confirm. Unresolved reports stay unplaced. Two audio examples plus microphone and typed input. |
| Desk and field crew | Complete | Two closure simulations, alternate route, independent baseline, assignment, confirmation, persistent shift ledger. |
| Software factory | Complete | Makefile, CI, Python live HTTP/database regression tests, Node dialogue tests, Docker Compose, disposable-room smoke test. |
| Speech verification | Complete locally | English microphone audio processed by the CPU worker through Chrome. Hindi WAV also processed; spelling errors observed, hence read-back. Optional worker image built. Browser vendor ASR depends on device/network. |
| Pitch | Complete | Searchable 11-page PDF, 98,438 bytes; editable PPTX included. Pilot numbers explicitly labelled. |
| Film | Complete locally | 150.33 seconds, 1440×810, H.264 / AAC with embedded English captions. Real running browser and recognizer. |
| External submission | In progress | Verify public GitHub and YouTube; optional hosted demo only if fully working. |

## Release gate
1. Run unit/dialogue tests. Start a clean Compose app without secrets. Run smoke through the public port.
2. Test the caller → desk → field journey in Chrome. Inspect mobile overflow and record outcomes.
3. Confirm room isolation, retry safety and data surviving restart.
4. Verify PDF page count and size, video duration and playback, repository visibility and external video availability. Only the first three external submission items are mandatory: GitHub, YouTube and deck.
