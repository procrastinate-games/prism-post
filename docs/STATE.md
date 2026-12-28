# Prism Post · 2026-12-28

Private draft for pg-website #59. The first free DeepSeek attempt stopped on the OpenCode usage limit. This checkpoint is not playable. The plan describes intended behavior, not verified browser features.

- Node unit tests passed 26/27. The translation usage check found 9 keys and expects more than 30. Recheck after UI integration without weakening the assertion.
- Vite cannot resolve src/main.js. Connect the Phaser scene, simulation, art, input and DOM overlay. Verify timing, pause and restart, localization, storage and responsive layouts.
- Finish the draft manifest, cover and cover generator, README, credit notices and browser smoke script. Check npm ci, npm test and npm run build, then verify the built game in a muted desktop and mobile iframe. Keep publication separate.
- Template policy revision 0f10bdc2cf1fc55cea4dfb803f6bc2d5cddc820d. Refresh before resuming.

## Independent review of 6947b88

Keep the simulation and catalogs. Before browser acceptance, address these points from Gemini Neon and the parent checks.

- Reproduced with createRun(42) and stepSim(state, 4). The first spawn event reports 3.8 seconds instead of its scheduled 0.8. Include spawn boundaries in stepping and compare event times across small and large steps.
- In art.js use numeric palette values for Phaser symbol fills. Resolve addButton's unused parent parameter and check texture recreation and disc direction in the scene.
- At 360 × 640 the best score and streak start at y=58 and y=62. Check actual bounds after wiring the scene, including Russian labels. Keep touch targets at least 44 CSS pixels.
- Fix Russian singular agreement in sr.result and tests, including 21. Use consistent forms of address and localize the Space key and seconds.
- Issue #59 requires a ten-sort streak test. It does not specify a ten-sort threshold for the bonus. Keep the planned multiplier starting at five and the milestone at ten.
