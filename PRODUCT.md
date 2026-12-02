# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday shoppers running a household: families, couples, and roommates. They buy many of the same items across
several stores, and some keep separate lists for different purposes (the weekly shop, a second home, a parent's
groceries). The primary scene is a person in a supermarket aisle on a phone, with one hand free and interrupted
attention; the secondary scene is the same person at home with paper receipts, deciding what the next trip needs. The
job: stop retyping the same list, know what is running out, walk the store without forgetting or duplicating things,
and see what the household actually spends and where.

## Product Purpose

Listys turns receipts and trips into household memory. A receipt photo is read into items the user reviews before
anything is saved; trips completed from a list teach that list. Over time each item carries how often and when it is
bought, its average price, its usual store and its last price at each store, and the household carries a record of what
it spent this month and where. That memory is used at the next decision: what a trip will take, which store was
cheaper, what the month has cost. Success is each trip and each month needing less effort
and less guessing than the one before, without the user configuring anything.

## Positioning

Ordinary list apps forget everything between trips, and spending apps never touch the list. Listys connects the two
through the receipt: the same reviewed receipt updates the list, the item's price and store memory, the trip it belongs
to, and the household's spending. The durable object is household memory; the list is where that memory is used, and
the receipt is how it is fed.

## Operating Context

- Start: a new account gets a base list called "Pantry", so the first item, receipt or trip needs no setup. Lists are
  flat: all sit on one screen; no groups, folders or stores contain them. Get Started tracks three steps (first list,
  first completed trip, three receipts) and disappears once they are met.
- Capture: photos from the device (1–5 per upload) or the in-app document scanner, with a crop review, corner
  adjustment, keep-original and retake. OCR runs asynchronously with visible status, retry and replace. A receipt with
  no readable lines cannot be reviewed or attached.
- Review: every extracted line is reviewed and editable before it is applied to a list or a trip. A line that names a
  known item differently ("LCH 2PCT 4.0L" for "2% Milk 4L") can be linked during review; the link is remembered for
  later receipts and always shown before it is applied. The store is read from the receipt header, matched to the
  user's own stores ("My Stores") and confirmed, created or skipped. The purchase day comes from the receipt, falls back
  to the upload day (labelled), and can be corrected.
- Plan: items on a list are checked as they run out; the checks persist across devices until bought. The user marks
  what is needed; the product does not predict it.
- Shop: a trip starts from a list, optionally scoped to a store; with checked items it takes only those, and it says
  what it includes before starting. Items are checked off in the aisle, grouped by category, with progress and a
  running estimate from known prices. One active trip per list; different lists can be shopped at the same time.
  Edits from two devices on the same item surface as a conflict the user resolves. Completing a trip always saves the
  purchases into the list; it can complete with unchecked items.
- Reconcile: receipts attach to an active or completed trip, one per confirmed store, after confirming line matches.
  Pending receipts do not count toward what the trip paid.
- Review spending: the dashboard shows this month's (or all-time) eligible receipt totals by store and category, and
  the last visit to each store.
- Share: a list and its trip can be shared through invitations so several people see the same live state.
- Mobile-first PWA used in-store, one-handed, often with poor signal; it is not fully offline.

## Capabilities and Constraints

- Shipped (PRD-v4, confirmed in production on 2026-11-24 except next-trip checks, added 2026-11-26): Pantry and flat
  lists; receipt upload and scanner; OCR with mandatory review; remembered item links; user stores with rename and
  merge; usual-store tags (learned or owner-chosen); average price per item; owner-only "Prices by Store" with the last
  receipt price per store and the cheapest known store; store-scoped trips; next-trip checks; live trip estimates;
  multi-receipt trip reconciliation; purchase-date editing; shopping history filtered by list; dashboard with This
  Month, Last Trip by Store and Get Started; receipt-backed spending by store and category.
- Price memory is factual: prices come only from the user's own receipts and say when they are from. An average is
  labelled "avg"; a trip estimate says how many items it covers and is never worded as an amount paid; a confirmed
  receipt total attached to a trip is shown as paid. Comparisons require compatible units.
- Removed: the "Likely Needed" dashboard card and its API were deleted on 2026-11-28 (commit `06a64a0`); the docs and specs
  mark it as retired. Never claim that Listys suggests or predicts what is running out.
- Not provided: live or external store prices, flyers, loyalty or point-of-sale integration, restock notifications,
  store maps or aisle planning, user-facing group management, fully offline shopping, automatic or fuzzy item
  matching (links are always user-confirmed).
- Sharing, invitations and collaborative live trips work and may be shown, but PRD-v4 keeps them outside the core
  release scope. They are a secondary capability, not the lead promise.
- Auth: email and password, or Google. One account tier; no paid plans, pricing page or billing.
- OCR is performed by Gemini or OpenAI depending on configuration ([data handling](docs/privacy/taste-profile.md)).
- Stable terminology in the product UI: **receipt**, **list** (base list), **trip** (the data model calls it a
  shopping session), **store**, **item**. A store is only where something was bought, never a container of lists.
  **Group** is not a visible word.
- Product requirements live in [`docs/prd/PRD-v4.md`](docs/prd/PRD-v4.md); behaviour specs in `openspec/specs/`.

## Brand Commitments

- Name and wordmark: **Listys**. The receipt/check mark with its blue vertical gradient (`#155DFB` → `#1447E6`, in
  `public/listys-logo*.svg`) is canonical and is not recoloured.
- The design system in [`docs/design/DESIGN.md`](docs/design/DESIGN.md) is binding for visual decisions; it is
  generated from the DS artifact and is not edited by hand.
- Voice: useful, not magical. No "revolutionary", no "effortless", no anthropomorphic AI claims. Action names stay
  stable across button, pending state and confirmation.
- Product and marketing copy is English, authored so it can be switched to Spanish without touching layout.
- One primary action across the marketing surface: create a free account. No pricing and no demo gate.

## Evidence on Hand

- Real: the product UI itself (scanner, receipt review, lists with checks, an active trip with categories, progress and
  estimate, Prices by Store, This Month spending, shared trips). This is the proof marketing may lean on.
- Confirmed claim: the OCR extraction target is 99% accuracy, stated as a commitment backed by the mandatory review
  step, never as a measured benchmark.
- Not real and never to be reused: "1k+ users", "5k+ receipts processed", "4.9/5 App Store rating", "10+ shared groups".
- There are no testimonials, customer logos, press mentions, third-party reviews or production metrics (PRD-v4 success
  measures have no baselines yet). Do not fabricate them. Figures shown in marketing mock-ups are illustrative and are
  labelled as such.

## Product Principles

1. **Memory, used at the next decision.** Every surface turns what the household already bought into help with what
   comes next: what is needed, what it will cost, where to buy it, what was spent.
2. **Intelligence stays invisible and explainable.** Frequency, intervals and prices change what the user sees and
   show the plain facts behind them; they never become settings, confidence scores or model language.
3. **Nothing is saved without review.** Extraction is always followed by a human-editable pass; this is the honest
   counterweight to any accuracy claim.
4. **One hand, interrupted attention.** In-store flows assume a phone, a moving person and partial focus: large
   targets, glanceable progress, reversible edits, saves that never block.
5. **Say only what is true.** Claims come from shipped capability or the user's own data; illustrative content is
   labelled as illustrative.

## Accessibility & Inclusion

WCAG 2.2 AA is the floor (4.5:1 body text, 3:1 large text and essential boundaries). Interactive targets are at least
44×44px in shopping, upload and mobile navigation. Status is never colour alone. No core task requires horizontal
scrolling at 320px. Reduced-motion users get final states immediately, including a stopped scan beam.
