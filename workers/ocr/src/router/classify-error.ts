import { APICallError, NoObjectGeneratedError } from 'ai'

import type { OcrFallbackReason } from '../config.ts'

/** `fatal` means asking another model would not help (bad credentials, a request the provider rejects): the page fails. */
export type ModelFailure = OcrFallbackReason | 'fatal'

function isTimeout(error: unknown): boolean {
	if (!(error instanceof Error)) return false
	if (error.name === 'TimeoutError' || error.name === 'AbortError') return true
	return error.cause !== undefined && isTimeout(error.cause)
}

const RETRYABLE_STATUS = new Set([408, 409, 425, 429])

export function classifyModelError(error: unknown): ModelFailure {
	if (isTimeout(error)) return 'timeout'
	// The model answered, but not with the shape the schema asks for.
	if (NoObjectGeneratedError.isInstance(error)) return 'invalid_output'

	if (APICallError.isInstance(error)) {
		const status = error.statusCode
		if (status === 408) return 'timeout'
		if (status === 429) return 'rate_limited'
		if (status !== undefined && (status >= 500 || RETRYABLE_STATUS.has(status))) return 'server_error'
		// 401 and 403 are credentials, 400 is a request the provider rejects: another model would fail the same way.
		// A 404 means this model name is gone, which does not say anything about the next one in the chain.
		return status === 404 ? 'server_error' : 'fatal'
	}

	// A dropped connection or a DNS failure carries no status.
	return 'server_error'
}
