# Three paces and the sound of the night shift

Player feedback on 5af4129. Keep the 90-second shift and three seals. The previous speed becomes Easy. First-time players get Normal. Always show the selected speed in the menu beside the other options, in English and Russian, with a large gold selected state and keyboard/touch controls. Use the existing paper and enamel style. Keep a separate local record for each speed. Do not disturb an active run.

## Design and verification

- [x] Easy / Normal / Pro use internal IDs easy, normal, pro. Preserve every Easy schedule and legacy best. Normal scales travel, arrival gaps and extra breathers by 2/3, Pro by 1/2. Keep the same tier boundaries for arrivals at 24 and 54 s. First delivery at 3.8, 2.2 or 1.7 seconds. Maintain the two-tap solution, score and three lives. Never speed up the game clock. Test many seeds and full shifts at each speed.
- [x] A cyan bay and a check mark show a correct match from approach until delivery, even in Express and Rainbow. Color always follows the foremost letter. Keep wrong turns red with an exclamation near the gate. Check the last envelope of all three modes.
- [x] Use a new original 90 s Sound instrumental with more momentum in each section. Add short responsive effects for turning, successful sorting, a bonus, a miss and an ending. No autoplay. Separate accessible music and effects switches in menu and pause. Persist both, default on, and stop on backgrounding, pause and exit. Resume at the right position, no duplicates.
- [x] Verify on the built game in muted Chrome including 360×640, 640×360 and desktop, both languages, denied storage, multi-run lifecycle and separate bests. Keep status draft.

## Implementation notes

The existing [game](https://github.com/procrastinate-games/prism-post/tree/5af4129) owns its deterministic scheduler and result logic. No issue, PR or release supplies this change. Reuse those modules, Phaser 3.90, DOM overlay and the game-audio skill. [Bee Rush](https://github.com/procrastinate-games/bee-rush/tree/main/src/audio) uses a sequencer and a single mute state. This game needs recorded music and independent switches, so use [native browser audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices) without an extra library, telemetry or runtime service. Sound MCP is connected for the original score, GitHub MCP for issue checks, no Phaser authoring MCP on 2026-12-29. Use project CDP for silent local tests. Autopilot recommendation returned 404, use the verified Zen rotation.
