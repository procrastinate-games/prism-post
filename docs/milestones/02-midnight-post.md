# Prism Post · Night mail above the rooftops

Compare with playable draft ab1d64c, same mechanics and inputs. Private design iteration.
Reuse the existing [Phaser 3.90](https://github.com/phaserjs/phaser/tree/v3.90.0) renderer, local textures, Nunito and Pacifico, the original identity and [Game Creator](https://github.com/PlayableIntelligence/game-creator) design review. No template or published issue solution in this project supplies an original scene for this setting. Phaser can load local WebP directly, so no additional plugin or network access is needed. Use the existing GitHub and T3 MCP tools, the Codex CLI ImageGen integration for original art and the isolated local CDP tests for muted browser checks. No connected Phaser authoring MCP. The autopilot recommendation endpoint returned 404. Use verified Zen rotation for implementation.

## GPT art direction

The first glance should tell a tiny story. An owl brings the last letter over sleeping roofs. Below, a brass sorting wheel directs it to one of three painted street postboxes. The player runs this little machine. The heart, star and crescent still carry every decision.

### Review of ab1d64c

| Area | Out of five | Decision |
|---|---:|---|
| Setting and depth | 2 | Replace the empty violet field and floating corner cards with a painted canal town. Keep the horizon visible. |
| First impression and identity | 2 | A large owl holding a sealed letter anchors the title. Give the primary action one strong color. |
| Palette and typography | 3 | Retain Cyrillic Nunito and the Pacifico logotype, with crisp ink shadow and a warm keyline instead of fuzzy glows. |
| Focal objects | 3 | Give the mail lane, wheel and slots shared materials and align their contact points. |
| Movement and transitions | 3 | Introduce the courier and postcard with different short settle motions. Let a few stars shimmer. |
| Feedback and particles | 4 | Retain the single-step rotation, existing bursts and red warning. Protect the incoming seal from other effects. |
| End of shift | 3 | Turn the summary into a stamped delivery receipt with a clear replay action. |
| Layout and touch | 4 | Preserve the tested controls and scale, including the minimum hit areas. |

No host overlay or character expressions in the original game. The owl is an illustrated courier, outside the input path.

## Implementation contract

Use the supplied image plates at natural aspect ratio. Crop scenery to cover the viewport with no seams, stretch or letterboxing. Keep the clock tower or lit windows visible at each side. The owl must be fully contained, including its satchel and letter. No image contains interface text. Render all text and controls live. Use the existing Phaser scene, responsive measurements, events and object cleanup.

**Color and materials.** Anchor the UI in midnight petrol #10253C, deep ink #10192E, paper #FFF1D2, brass #E9AB56 and warm highlights #FFE5A1. The main action is a rich vermilion lacquer key with a dark red lower lip, fine honey rim and ivory lettering with strong contrast. Use it consistently for play, resume and replay. Secondary buttons are pale paper with ink labels. Subdued buttons use dark enamel and ivory text. Retire the lavender gradient, glassy purple panels, wide blur and generic neon halos. Use thin shadows that describe layers. Keep the three gameplay families distinct, with dark symbols on lit enamel and matching wax, rose red, marigold and turquoise. Do not recolor the red warning as a reward.

**Title screen.** Aim for an illustrated title page. On 640×360 the left half carries a compact cream-and-gold Prism Post wordmark, short tagline and a large courier in place of the old spinning disc. Reserve 130–150 design units of height for the owl, leaving air around its face. Arrange the two small time/seal labels in one compact line. On 360×640 use the top third for the wordmark and courier as one composition. Stagger them horizontally or use a shorter single-line title to fit a clearly visible owl. Never let the owl overlap text, badge or globe. The right-hand (portrait lower) instruction postcard has a slightly tilted ivory stock, fine inset border, alternating red and teal airmail trim, a subtle stamped corner or cancellation lines, small numbered seals and ink labels. Keep steps short, readable and generously spaced in both languages. Fit the existing primary button and keyboard hint beneath. Preserve the globe in the upper right, unobtrusive record at left and version at bottom. A 250–400 ms arrival, gentle hover and subtle glints may run behind instantly active controls. No screen flash.

**Play.** The player should be able to follow a letter straight down the center from the chute to the matching seal even at Express speed. Keep rooftops richly colored toward the edges. Apply a local dark wash only where needed for the score, chute and controls. Replace the dashed rectangle with a recessed ink-blue chute, paired brass rails, shaded top lip, small fasteners and directional marks. Give the wheel a broad metal rim with alternating glints and recessed notches, an obvious stationary intake pointer, dark housing and three inset colored wax medallions. Preserve the corrected unwrapped rotation and upright symbol drawing. Use cream folded letters with contrasting wax seals. Build a single warm wooden counter beneath the three boxes. Redraw the boxes as little dimensional postal pillars, individual curved lids, dark recessed slot with brass edge, front enamel panel, centered cream insignia, feet and cast shadow. Remove the flags that poke into adjacent boxes and the stripe across each medallion. Ensure the actual mouth of each slot matches the landing coordinates. Keep the owl out of the moving letter path. On wide screens it can perch unobtrusively at the left of the counter below the score. Leave it off the small playfield if crowded. Make the score, timer, bonus, lives and pause feel like the instruments of one night shift. No large opaque overlay obscuring the town.

**Pause and outcome.** Use the same ink, gold, stamped paper and lacquer controls throughout, including the DOM language panel and loading background. Pause should still show the frozen scene through a restrained navy scrim. The results are a finished mail receipt with clear score, three values, a celebratory stamped motif on success or a cracked seal on failure. Keep the last frame and delay, current localization and visibility of each outcome. Do not put English text into art.

## Acceptance

- [x] Compare the actual old and new title, play at seed 42, warning, pause and result screens. A reskin must change the composition, setting, machine, letters, mailboxes, HUD and cards together.
- [x] Show the city and sharp, undistorted artwork at 360×640, 640×360 and desktop in English and Russian. Keep 44 CSS px controls, keyboard focus, touch, Canvas fallback, DPR changes and iframe support.
- [x] Preserve round rules, duration, seed schedules, motion timing, hit targets, localized text, persistent storage, silence, dependencies and draft status. Keep code within the rendering layer and its styles. No new analytics, external assets or requests. Reuse textures and avoid per-frame drawing allocations.
- [x] Run the full tests without weakening them. Generate the cover from the new game and validate the clean build and publisher metadata. No deployment.

## Verification

The parent compared title, warning, play, pause and results in muted Chrome. The first implementation sized both backdrops as square textures and put a large seal behind the receipt heading. Use the actual image dimensions for uniform scaling, keep the seal alongside the score, and avoid shadows on dark text over paper. The final pass also moved the intake marker above the wheel and separated the owl, wordmark and instructions. The browser suite now checks the selected painting and rendered aspect ratio in three viewports.

Recreate the comparison with the same test suite in separate checkouts at ab1d64c and the revised draft. Compare the menu and gameplay screenshots in each checkout's `artifacts/screenshots/`. The original game is private and remains playable from that commit.
