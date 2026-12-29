# Setup checklist (do this the day before)

## Environment

- [ ] The app is running on the VPS (or locally with `npm start`) and opens over HTTPS.
- [ ] Settings > AI assistant shows the Claude key as saved (the key itself is never shown). Settings > "AI usage and budget" has a budget that covers the demo (about 40 AI calls).
- [ ] Settings > Agents mode is **Approve**. Nothing in the demo is sent to anyone; Approve lets you show the gate.
- [ ] The browser is Chrome or Edge with hardware acceleration on, window at 1920 x 1080 (or full screen with F11), zoom 100%.
- [ ] Do a Ctrl+F5 once after any update.

## Data

- [ ] Settings > Data > **Restore demo** to start from the shipped demo cards, then delete or ignore cards you do not need.
- [ ] Remove any real client data: use a clean copy of the install for demos to clients.
- [ ] Pick the demo day and write the dates: D+4, D+6, D+9, D+10, D+12, D+21 as real YYYY-MM-DD dates in the [prompt sheet](99-prompt-sheet.md).
- [ ] Keep the six sample cards in [01-sample-data.md](01-sample-data.md) at hand.

## Dry run

- [ ] Run the whole [run of show](00-demo-plan.md) once, at full speed, the day before.
- [ ] Note the time each AI answer takes on this connection; if the AI is slow, keep an answer back and narrate while it works.
- [ ] Have these tabs ready: the office, a second tab with the Process map, and the deck.

## Backup plan

- If the AI is unreachable: the CEO still understands plain-word orders ("move Al Futtaim to Training won", "Nour, follow up Al Futtaim"), and reps use their built-in text. Say so and continue.
- If 3D is slow on the machine: close other tabs, lower the browser zoom to 80% or use the Pipeline tab for the working parts.
- The deck has a screenshot for every module in case the live app cannot be shown.
