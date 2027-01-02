const REASONS: Record<string, string> = {
	page_order: 'The photos may be out of order, so the lines and the total don’t add up.',
	missing_lines: 'Some lines seem to be missing: the items don’t add up to the total. A part of the receipt may be missing from the photos.',
	currency: 'The prices seem to be in more than one currency, or not in the one you usually use.',
	low_confidence: 'Part of the receipt was hard to read, so we can’t be sure of what we found.',
}
const DEFAULT_REASON = 'We weren’t sure about what we found on this receipt.'

/** Why a read was not accepted (`review_reason`), in words for the person. */
export function getReviewReasonText(reason: string | null | undefined): string {
	return (reason && REASONS[reason]) || DEFAULT_REASON
}
