# Mobile game scoring rubric

Score each facet independently. The target is **9/10 or higher on every row**.

| Facet | Final score | What must work to earn 9/10 |
| --- | --- | --- |
| Speed to play | **9/10** | One tap on **New game** opens blank name fields. After entering two names, **Start** opens the first target. **Continue** restores an unfinished game in one tap. The **Demo** link in **Help** opens sample guesses. Location permission can wait until the mile starts. |
| Copy and clarity | **9/10** | Home explains the game in one sentence. Each round shows its target, the information needed now, and one prominent next action. Rules, past guesses, and roster changes are available when wanted. A GPS problem explains how to recover. |
| Mobile usability | **9/10** | With two named players, the main action is visible on a 320 × 568 phone and in 568 × 320 landscape. Interactive controls have at least a 44 × 44 CSS pixel target. Long names, six players, and 200% text reflow without horizontal scrolling. Inputs have accessible names, focus is visible, and dialogs return focus when closed. |
| Visual polish | **9/10** | Across launch, setup, play, scoring, demo, and dialogs, use navy cards and cobalt actions with vermilion and amber accents. Check the postcard, focus rings, disabled controls, and backdrops against that palette. The target, live count, and winners each stand out at the right moment. |
| Game continuity | **9/10** | Play through a real-trip flow with simulated location and through the timed demo. Verify counting, undo, permission recovery, pause, reload, resume, score totals, ties, roster edits, and replay. Replacing an unfinished trip with an open or scored mile requires confirmation. Demo play preserves the real trip. |

## Assigning scores

- **0–4** indicates a blocked task, lost progress, or unreadable controls.
- **5–7** means the task works on a typical phone but several checks in its row fail.
- **8** means one check still fails, including a failure specific to small screens, landscape, or large text.
- **9** requires the full row to pass in browser testing and visual inspection.
- **10** adds observation of first-time passengers using the flow successfully on physical phones during a trip.

## Results from this pass

The browser review covered 167 screen and viewport observations in each of Chromium and WebKit. Phone sizes were 320 × 568, 360 × 640, 390 × 844, 430 × 932, 568 × 320, and 844 × 390 CSS pixels. Tablet and desktop checks used 768 × 1024 and 1280 × 800.

- The postcard, controls, score displays, and dialogs were reviewed together after the palette change. Primary button text has a 7.24:1 contrast ratio on cobalt. Card text measures 13.51:1 on navy.
- The first review caught the launch button below the fold in landscape. The final layout kept start, count, score, replay, and GPS recovery actions in view with two players.
- Large-text inspection exposed a target heading breaking into single letters. Letting it take the full card width kept words legible. The final layout checks passed for horizontal overflow and tap sizes. Automated accessibility checks on the main screens and dialogs reported zero violations.
- A touch-triggered WebKit dialog initially lost its return focus. The final pass verified that closing Help returns focus to its launcher.
- A fresh visit showed **New game** and saved the roster after two names were entered and the game started. Finished trips, saved names, and a canceled first mile all went straight from **Start** to guesses. An open round or scored miles in an unfinished trip triggered the replacement prompt.
- Both engines opened the timed demo from **Help** during a real mile and returned to the saved distance, sightings, and guesses. Tests also restored an older save, handled an update from another tab, and played with device storage unavailable. All 18 deterministic game tests passed.

## Repeating the review

1. Start with empty browser storage. Open **New game**, check that the names are blank, and enter two players. Start the game, edit the guesses and roster, and start the mile.
2. Deny location, retry, and supply a simulated route. Count, undo, pause, reload, and resume. Compare the distance and count before and after the interruption.
3. Review the final count, score the mile, and switch score views. Try both choices when replacing an unfinished trip. Finish a trip, open its scores, then check that starting a new game goes directly to guesses.
4. Open **Help**, select **Demo**, and let the sample mile finish. Return to the real trip and check its saved state.
5. Repeat on a narrow phone and in landscape. Inspect dialogs, tap areas, keyboard focus, long target names, a six-player roster, and 200% text. Rerun the affected checks after each fix.

<details>
<summary>Postcard artwork and generation prompt</summary>

The built-in ImageGen tool recolored the original postcard. Two WebP sizes are bundled with the game. [Mobile artwork](../dist/art/desert-mile-navy-small.webp) · [Larger artwork](../dist/art/desert-mile-navy.webp)

> Recolor this full-bleed 3:2 road-trip postcard as a six-ink screen print. Use deep midnight navy for the winding asphalt, the car windows and the darkest shadows; cornflower and indigo for the distant mountain ridges; vermilion for the station wagon and sandstone mesas; apricot, ochre and warm ivory for the dry scrub, sun and sky. Every bush is dry amber or russet. Keep the original rear-view car, luggage, S-curve, landmark positions, flat shapes and fine paper grain. Strictly exclude green, turquoise, teal, olive, mint and sage everywhere, including ink mixtures and shadows. Wordless illustration, same crop.

</details>
