/**
 * The Privacy and Terms pages. DRAFTS written from what the app does today (see docs/privacy/taste-profile.md and the code);
 * they are not legal advice and need a legal review, a contact channel for data requests and the owner's details before
 * they are relied on. Components only lay this copy out, so a Spanish switch replaces this file.
 */

export type LegalSection = { title: string; paragraphs?: string[]; items?: string[] }
export type LegalDocument = { path: string; title: string; updated: string; intro: string; sections: LegalSection[] }

export const LEGAL_UPDATED_LABEL = 'Last updated'

export const LEGAL_PRIVACY: LegalDocument = {
	path: '/privacy',
	title: 'Privacy Policy',
	updated: 'December 1, 2026',
	intro: 'This page explains what Listys keeps, who processes it and what you can delete. It describes how the app works today.',
	sections: [
		{
			title: 'What Listys keeps',
			items: [
				'Your account: your email, and your name and photo if you sign in with Google.',
				'Your lists: items, quantities, notes and categories.',
				'Your trips: what you checked and when you finished.',
				'Your receipts: the photos, the items read from them, prices, store names, purchase dates and the totals you confirm.',
				'What Listys works out from them: how often you buy an item, its average price and its usual store.',
			],
		},
		{
			title: 'Receipt photos and AI reading',
			paragraphs: [
				'Photos are kept in private storage tied to your account and opened only through short-lived links.',
				'To read a receipt, Listys sends its images to an AI service, Google Gemini or OpenAI. Only the photos you choose to upload are sent. How long the provider keeps them is set by the provider’s own terms, not by Listys.',
			],
		},
		{
			title: 'Sharing',
			paragraphs: [
				'Anyone who opens an invitation link and accepts it joins that list and can see its items and trips. You can revoke the link and remove people who joined.',
				'Spending totals and price comparisons are not shared. They stay with the account that owns the receipts.',
			],
		},
		{
			title: 'Cookies and device storage',
			paragraphs: [
				'Listys uses cookies to keep you signed in. Your device also stores your theme choice and the checks you make without signal until they sync. Listys does not use advertising or analytics trackers.',
			],
		},
		{
			title: 'Deleting your data',
			paragraphs: [
				'You can delete lists, items, trips and receipts yourself. Deleting a receipt also removes its photos from storage; if that step fails, an image can stay until it is cleaned up.',
				'Deleting your whole account and exporting all your data are not available in the app yet.',
			],
		},
		{
			title: 'Who can see your data',
			paragraphs: ['Other accounts cannot read your lists, trips or receipts. The only people who see a list are the people you share it with.'],
		},
		{
			title: 'Changes to this page',
			paragraphs: ['If something changes in a way that matters, the date at the top changes with it.'],
		},
	],
}

export const LEGAL_TERMS: LegalDocument = {
	path: '/terms',
	title: 'Terms of Use',
	updated: 'December 1, 2026',
	intro: 'These are the plain rules for using Listys. By creating an account you accept them.',
	sections: [
		{
			title: 'Your account',
			paragraphs: [
				'Listys is free and has one kind of account. Keep your sign-in details safe: what happens in your account is your responsibility.',
			],
		},
		{
			title: 'Receipts and what you upload',
			paragraphs: [
				'Upload only receipts you are allowed to share. Your lists, receipts and photos stay yours. You allow Listys to store and process them to run the app, including sending receipt images to the AI service described in the Privacy Policy.',
			],
		},
		{
			title: 'Reading is automated',
			paragraphs: [
				'Reading a receipt is automatic and can be wrong. Nothing joins a list until you review it. Check names, quantities and prices before you rely on them.',
				'A trip estimate is worked out from known prices. It is not an amount paid.',
			],
		},
		{
			title: 'Shared lists',
			paragraphs: ['You are responsible for who you invite. Everyone on a shared list can see it and take part in its trips.'],
		},
		{
			title: 'Fair use',
			paragraphs: ['Do not try to reach other people’s data, overload the service or use it to break the law.'],
		},
		{
			title: 'Availability',
			paragraphs: [
				'Listys is provided as it is. It may be unavailable at times, may contain errors and may change. Features can be added or removed.',
			],
		},
		{
			title: 'Changes to these terms',
			paragraphs: ['If these terms change in a way that matters, the date at the top changes with it.'],
		},
	],
}
