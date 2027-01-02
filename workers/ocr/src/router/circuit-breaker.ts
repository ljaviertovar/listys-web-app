// Per model and per Lambda instance, in memory: a shared state would add a database write to every call, and with a
// concurrency of 20 the imprecision between instances is acceptable.

export interface CircuitBreakerOptions {
	failureThreshold: number
	cooldownMs: number
	now?: () => number
}

export class CircuitBreaker {
	private readonly failures = new Map<string, number>()
	private readonly openUntil = new Map<string, number>()
	private readonly now: () => number
	private readonly options: CircuitBreakerOptions

	// No parameter property: the worker's TypeScript stays erasable so Node can run it without a build step.
	constructor(options: CircuitBreakerOptions) {
		this.options = options
		this.now = options.now ?? Date.now
	}

	isOpen(key: string): boolean {
		const until = this.openUntil.get(key)
		if (until === undefined) return false
		if (this.now() < until) return true

		// The cooldown is over: let one call through to see whether the model is back.
		this.openUntil.delete(key)
		this.failures.set(key, this.options.failureThreshold - 1)
		return false
	}

	recordSuccess(key: string): void {
		this.failures.delete(key)
		this.openUntil.delete(key)
	}

	/** `true` when this failure opened the circuit. */
	recordFailure(key: string): boolean {
		const count = (this.failures.get(key) ?? 0) + 1
		this.failures.set(key, count)
		if (count < this.options.failureThreshold) return false
		this.openUntil.set(key, this.now() + this.options.cooldownMs)
		return true
	}
}
