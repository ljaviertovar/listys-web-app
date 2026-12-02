---
version: 1
slug: "src-components-marketing-landing-page"
primary_target: "src/components/marketing/landing-page"
related_targets: ["src/app/(marketing)/page.tsx"]
---

Scope: the public marketing landing page at `/`: hero, receipt band, money, memory, how it works, shared lists, FAQ, closing CTA. Visitor mode: Persuade. Rewritten 2026-12-01 to describe the shipped thermal-paper build; the earlier "pile" contract is retired.

Audience: a household shopper who buys the same things across several stores, keeps paper receipts, retypes lists and does not really know what the month costs. Job on this page: understand that a receipt they already have becomes a reviewed, reusable list and a memory of prices, stores and spending, and create a free account.

Action: one primary action, `Create Free Account` (email or Google), repeated after the money proof and at the close. A ghost anchor link, `See How It Works`, may sit beside it in the hero; nothing else competes. Privacy and Terms are linked in the footer and under the closing action. No pricing, no demo gate.

Proof allowed: the product UI itself, rebuilt from the app's real components; figures in mock-ups are illustrative and labelled as such. Every claim must map to a shipped capability in PRODUCT.md (next-trip checks, Prices by Store and This Month spending are shipped; predicting what is running out, restock notifications, live prices and fully offline shopping are not). Forbidden: `1k+ users`, `5k+ receipts processed`, `4.9/5 App Store rating`, `10+ shared groups`, testimonials, logos. The 99% figure ships only as a commitment next to the review step, never as a measured statistic. Sharing is real and shown, but secondary.

Copy is English, held in `src/data/constants/landing.ts` so a Spanish switch needs no layout work.

## Direction contract

THESIS: A till receipt, read once, becomes household memory. The page is itself a receipt: it prints the promise, shows the cryptic till lines turning into a clean list, then itemises what that memory gives back (prices and spending, what it remembers, how to start, sharing) and closes on a "$0.00" total.

OWN-WORLD: the thermal paper world in DESIGN.md (root), built from the `paper-*` tokens in `docs/design/DESIGN.md`. Bricolage Grotesque display, Source Sans 3 copy, IBM Plex Mono for everything a receipt prints. Perforated section breaks, dotted-leader tallies with a ruled total, receipt numbering ("No. 0001") only inside the printed receipt pictures and no section numbers or kickers above headings, a decorative barcode. Blue only for the primary action and checked state; entity colours follow the DS (store violet, receipt cyan). No gradient text, no mesh gradients, no floating capability badges, no grid of equal icon cards.

STORY: promise and tally → receipt band (raw till code next to the cleaned row) → money (prices by store, spending this month) → memory (what the list keeps from trip to trip) → how it works in three steps with the review step → several people on one live list → three honest answers → the closing total and the action.

FIRST VIEWPORT: left, mono label row ("Receipt → list · No. 0001 · Free"), the ink headline `Never write the same shopping list twice.` at display scale with "twice." struck through in blue, one paragraph, the primary action and the anchor link, and on desktop a dotted-leader tally ending in `Items added without your review: 0`. Right, a tilted receipt behind a phone holding that receipt's items as a trip in progress. A sky scan beam sweeps the receipt on a loop; under reduced motion it stops at a fixed position.

FINISH: claims verified against PRODUCT.md, copy routed through `landing.ts`, reduced-motion final states, WCAG 2.2 AA on paper tokens.
