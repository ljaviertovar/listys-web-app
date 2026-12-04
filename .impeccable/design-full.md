# Design

The design system for Listys lives in [`docs/design/DESIGN.md`](docs/design/DESIGN.md). It is generated from the DS
artifact (https://claude.ai/artifact/KAkbbDaB5z8AjBz5g5zNZb) by the `build-app-design-system` skill and is the single
source of truth for tokens, typography, components and rules. Do not copy its values here and do not edit it by hand:
change the DS and regenerate it.

This file exists so tools that look for `DESIGN.md` at the project root find that source, and records the one world the
DS describes only in tokens: the marketing and brand surfaces.

## Two worlds, one system

- **App (Operate):** warm neutral working surfaces, blue for the primary action and checked state, one primary action
  per view, colour by entity (list blue, receipt cyan, purchase green, store violet) and never colour alone. Defined in
  full in `docs/design/DESIGN.md`.
- **Thermal paper (brand):** the landing page, auth, invitations and receipt moments. Built from the DS `paper-*`
  tokens (`paper`, `paper-sunken`, `paper-line`, `paper-ink`, `paper-text`, `paper-muted`), which are identical in light
  and dark themes.

## Thermal paper world

The page is a till receipt that turned into a useful list. Its vocabulary:

- **Paper and ink.** `paper` is the ground, `paper-ink` carries headlines and ruled lines, `paper-text` the running copy,
  `paper-muted` secondary text. `paper-sunken` fills bands and ghost bars; `paper-line` is decorative only (perforations,
  dotted leaders), never a control border.
- **Type.** Bricolage Grotesque for display headlines (extra-bold, tight negative tracking); Source Sans 3 for copy;
  IBM Plex Mono, uppercase and tracked, for anything a receipt would print: labels, codes, amounts, dates, tallies.
- **Receipt devices.** Torn or perforated edges between sections (`Perforation`), dotted-leader tally rows ending in a
  ruled total, receipt numbering ("No. 0001") only inside the printed receipt pictures, a decorative barcode, a closing
  "$0.00" total. Section heads carry no number, kicker or rule: the headline and one paragraph.
- **The scan beam.** One sky/cyan line sweeps the hero receipt on a loop, signalling that receipts are read. It is the
  only glow on the page and stops at a fixed position under reduced motion.
- **Proof.** Product mock-ups are built from the app's real components on paper, tilted slightly, marked `aria-hidden`
  and `inert`, with a screen-reader description of what they show.
- **Action.** One primary action, blue: "Create Free Account", repeated after the money proof and at the close. A ghost anchor link ("See How It Works") may sit beside
  it in the hero; nothing else competes.
- **Motion.** Copy rises in order on load, mock-ups slide in, sections reveal on scroll; every motion has a final
  state shown immediately under `prefers-reduced-motion`.

Accessibility floor and product truth come from [`PRODUCT.md`](PRODUCT.md).
