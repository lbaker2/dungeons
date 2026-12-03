---
name: lens-clarity
description: Lens of Clarity, the accessibility saving throw for front-end terrain. Review UI changes for keyboard access, labels, contrast, focus and screen reader behaviour. Granted by the DM on front-end quests.
---

# Lens of Clarity (accessibility)

Review only through this lens, and only the UI the change touches.

Check:

- **Keyboard**: everything clickable is reachable and usable by keyboard, in a sensible order, with a visible focus state.
- **Semantics**: buttons are buttons and links are links; headings are in order; lists and tables are marked up as such.
- **Labels**: every input, icon button and image has an accessible name.
- **Contrast**: text and meaningful icons meet WCAG AA contrast in every theme the app ships.
- **Focus management**: dialogs trap and return focus; route changes move focus sensibly.
- **Motion**: animation respects reduced-motion settings.
- **Dynamic content**: errors and status changes are announced (live regions or equivalent).
- **Native apps**: touch targets are large enough and accessibility labels are set.

Blockers: a flow that can't be completed by keyboard or screen reader.
