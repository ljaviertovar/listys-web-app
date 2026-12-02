/**
 * The copy of the public landing page (`/`). Components only lay these strings out, so a Spanish switch replaces this
 * file and touches no layout. Product facts here must match PRODUCT.md: sign-in is Google or email, there is one free
 * account, and Listys never predicts what is running out (the user checks it).
 *
 * Not here: the fixture data of the product pictures (item names, stores, prices) in `landing-page/mockups` and the
 * strings the app's own components draw inside them.
 */

export const LANDING_CTA = {
	label: 'Create Free Account',
	/** The header on a phone, where the full label does not fit next to the brand and "Sign In". */
	shortLabel: 'Create Account',
	href: '/auth/signup',
}

export const LANDING_HEADER = {
	navLabel: 'Sections',
	signIn: 'Sign In',
	skip: 'Skip to Content',
}

export const LANDING_HERO = {
	eyebrow: ['Receipt → list', 'No. 0001', 'Free'] as const,
	/** The last word is printed struck through. */
	title: { lead: 'Never write the same shopping list', struck: 'twice.' },
	body: 'Photograph a receipt you already have. Listys reads the items so you can review them and choose what to add to a reusable list. Over time, your own receipts also show what the month costs and where each item cost you less.',
	howLink: 'See How It Works',
	tally: [
		{ term: 'Credit card', value: 'Not needed' },
		{ term: 'Prices', value: 'From your own receipts' },
		{ term: 'Account', value: 'Free, no paid tier' },
	],
	tallyTotal: { term: 'Items added without your review', value: '0' },
	/** The same facts packed into the phone's 2×2 strip. */
	tallyCompact: [
		{ term: 'Credit card', value: 'Not needed' },
		{ term: 'Prices', value: 'Your receipts' },
		{ term: 'Account', value: 'Free' },
		{ term: 'Added without your review', value: '0 items' },
	],
	pictureSummary: 'A phone showing the twelve items from that receipt as a shopping trip in progress, three of twelve collected.',
}

export const LANDING_RECEIPT_BAND = {
	title: { till: 'Receipts are written for the till.', you: 'Your list is written for you.' },
	body: 'Listys reads each printed line into a name, a quantity and a price. A line that looks like something already on your list is suggested as a match; you confirm it, and Listys remembers the link for the next receipt.',
	columns: { receipt: 'On the receipt · Example', list: 'In your list' },
	result: '9 items added to “Pantry” · 3 were already there',
	/** What the review step did with each line of the example. */
	outcomes: {
		confirmed: 'Match suggested, confirmed by you',
		remembered: 'Linked before, remembered',
		added: 'Nothing similar on your list: added as new, name as printed',
	},
}

export const LANDING_MONEY = {
	title: 'Know what it costs, and where it costs less.',
	body: 'Every receipt you keep is also a price list. Listys adds them up into what each month costs, where the money goes, and which store sold you each item for less.',
	learns: [
		{
			mark: '%',
			title: 'Where it is cheaper',
			text: 'Each item keeps the last price at every store you bought it, per unit too, and marks the cheapest.',
		},
		{
			mark: '∑',
			title: 'What a month costs',
			text: 'Spend by store and by category, with the change from the month before and the average receipt.',
		},
		{
			mark: '↻',
			title: 'How you shop',
			text: 'How many times you bought an item, the days between trips and the last time, so habits show up on their own.',
		},
	],
	footnote: 'Nothing is scraped or guessed: the more receipts you keep, the sharper it gets.',
	itemCaption: 'On every item',
	dashboardCaption: 'On the dashboard',
	stamp: { above: 'Same dozen', value: '$0.51 less', below: 'at No Frills' },
	ctaNote: 'No card · No paid tier',
}

export const LANDING_MEMORY = {
	title: 'Every trip starts where the last one left off.',
	body: 'There is nothing to set up and no number of trips to reach. Each receipt and each finished trip adds to the list, so every shop starts closer to done than the one before.',
	learns: [
		{ mark: '#', title: 'Your items, in your words', text: 'Clean names, quantities and your notes stay on each item, trip after trip.' },
		{
			mark: '!',
			title: 'You mark what is running out',
			text: 'Check items on the list as they run out. The next trip takes just those, and says what it includes before it starts.',
		},
		{ mark: '↺', title: 'Every trip, kept', text: 'Finished trips stay in history, so nothing you bought gets lost.' },
	],
	compare: {
		switchLabel: 'Compare trips',
		summary:
			'The Pantry list after its first receipt, with four items and their average prices. A few receipts later, each item shows its usual store and, on three of them, a note the person wrote; almond milk and eggs are checked, so the next trip takes those two.',
		first: { label: 'Trip 1', caption: 'After the first receipt', count: '4 items' },
		later: { label: 'Next trip', caption: 'Same list, a few receipts later', count: '2 to buy' },
		groupCount: '4 items',
		bar: { label: 'Checked items', count: '2', toBuy: 'to buy', detail: 'The next trip takes only these', action: 'Start Shopping' },
	},
}

export const LANDING_HOW_IT_WORKS = {
	title: 'Three steps the first time. After that, mostly the third.',
	body: 'The receipt is how the list gets fed. The list is what you actually use in the store.',
	swipeHint: '3 steps · Swipe for review →',
	stepLabel: 'Step',
	steps: [
		{
			number: '01',
			verb: 'Read',
			title: 'Photograph the receipt',
			text: 'Up to five photos in one upload. Listys reads them in the background, and the store name comes from the receipt itself.',
			footTerm: 'Photos',
			footValue: '1–5 / upload',
			image: {
				src: '/images/landing/step-01.webp',
				alt: 'A shopper photographing a grocery receipt with the Listys upload screen open on their phone.',
			},
		},
		{
			number: '02',
			verb: 'Review',
			title: 'Confirm each match, then keep it',
			text: 'Listys compares each line with your list and suggests a match when one looks right. Confirm it, choose another item, or add the line as new. Nothing joins the list until you tap Add or Update.',
			footTerm: 'Saved unreviewed',
			footValue: '0 lines',
			image: {
				src: '/images/landing/step-02.webp',
				alt: 'A shopper reviewing the items Listys read from a receipt, next to the paper receipt on a kitchen counter.',
			},
		},
		{
			number: '03',
			verb: 'Shop',
			title: 'Shop it, and the list learns',
			text: 'A trip is a copy of the list, so the original stays intact. Finishing the trip saves what you checked back into the list.',
			footTerm: 'Every finished trip',
			footValue: 'Updates the list',
			image: {
				src: '/images/landing/step-03.webp',
				alt: 'A shopper checking items off a Listys shopping trip while pushing a cart through the store.',
			},
		},
	],
	upload: { store: 'Market Fresh', detail: '1 photo · 9 Nov', status: 'Reading' },
}

export const LANDING_SHARED = {
	title: 'Two of you, one list, at the same time.',
	body: 'Share a list with the people you shop for. Everyone on it sees the same trip, and a check on one phone shows up on the others.',
	photoAlt: 'Two shoppers checking their phones while sharing a grocery list.',
	syncSummary: 'Noah checks almond milk, and it shows as checked on Maya’s phone.',
	noah: { who: 'Noah · in the aisle', name: 'Noah' },
	maya: { who: 'Maya · at home' },
	arrivedCheck: (name: string) => `Checked by ${name} · now`,
	offline: { title: 'Signal drops in the store?', text: 'Your checks wait on the phone and save when it reconnects.' },
}

// Only what no section above already answers: the receipts that work, life without receipts, and where the photos go.
export const LANDING_FAQ = {
	title: 'Before you create an account',
	body: 'The things worth knowing before you hand over an email address.',
	sheetTitle: 'Questions',
	count: (total: number) => `${total} items`,
	/** The receipt's line code: Q1, Q2, … */
	itemPrefix: 'Q',
	items: [
		{
			question: 'Which receipts work?',
			answer:
				'Photos of printed receipts, as JPEG or PNG, up to ten megabytes each and up to five per receipt. A flat, well-lit photo of the whole receipt reads best, and the store name is read from the receipt itself.',
		},
		{
			question: 'Do PDF or email receipts work?',
			answer: 'Not yet. Listys reads photos of printed receipts. For an email or PDF receipt, a screenshot saved as JPEG or PNG is the closest option.',
		},
		{
			question: 'Is my spending shared with my household?',
			answer:
				'No. Spending totals and price comparisons come from the receipts you upload and stay with your account. A list you share, and its trips, are visible to everyone on it.',
		},
		{
			question: 'Can I use it without receipts?',
			answer:
				'Yes. Type items into a list and shop from it like any list. Prices, the cheapest store and your spending come only from receipts, so those fill in once you add some.',
		},
		{
			question: 'What happens to my receipt photos?',
			answer:
				'They are kept in private storage tied to your account and opened only through short-lived links. To read a receipt, its images are processed by an AI service, Google Gemini or OpenAI. Deleting a receipt also deletes its photos.',
		},
	],
}

export const LANDING_GET_STARTED = {
	priceLabel: 'What Listys costs',
	price: { whole: '$0', cents: '00', spoken: '$0.00' },
	priceNote: 'Not a trial · No card · No paid tier',
	title: 'Start with the receipt in your pocket.',
	body: 'One receipt is enough to start a list. Every receipt after it makes the list, and its prices, sharper.',
	signIn: 'Google or email sign-in',
	consent: 'By creating an account you accept the',
	and: 'and',
	legal: [
		{ label: 'Terms', href: '/terms' },
		{ label: 'Privacy Policy', href: '/privacy' },
	],
	image: { src: '/images/landing/cta-create-acc.webp', alt: 'A shopper tucking a grocery receipt into a pocket.' },
}

export const LANDING_FOOTER = {
	navLabel: 'Footer',
	sectionsTitle: 'Explore',
	legalLabel: 'Legal',
	thanks: 'Thank you!',
	legal: [
		{ label: 'Privacy', href: '/privacy' },
		{ label: 'Terms', href: '/terms' },
	],
	tagline: 'Turn a receipt into a list your household will actually reuse.',
	builtBy: 'Built by',
	author: { label: 'ljaviertovar.dev', href: 'https://www.ljaviertovar.dev/' },
}
