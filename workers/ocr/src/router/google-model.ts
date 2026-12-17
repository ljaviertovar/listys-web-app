import { google, type GoogleLanguageModelOptions } from '@ai-sdk/google'
import { generateText, Output } from 'ai'

import { pageOutputSchema, type PageOutput } from './page-schema.ts'

export interface ModelCall {
	model: string
	prompt: string
	image: Uint8Array
	mediaType: string
	signal: AbortSignal
	thinkingLevel: 'low' | null
	temperature: number
	maxOutputTokens: number
}

export interface ModelAnswer {
	output: PageOutput
	inputTokens: number
	outputTokens: number
}

/** What the router needs from a model, so tests can replace the network call. */
export type GenerateAnswer = (call: ModelCall) => Promise<ModelAnswer>

export const generateWithGoogle: GenerateAnswer = async call => {
	const result = await generateText({
		model: google(call.model),
		output: Output.object({ schema: pageOutputSchema }),
		temperature: call.temperature,
		maxOutputTokens: call.maxOutputTokens,
		abortSignal: call.signal,
		// SQS owns the retries: an SDK that retries on its own would pay for the same page twice.
		maxRetries: 0,
		providerOptions: {
			google: {
				...(call.thinkingLevel ? { thinkingConfig: { thinkingLevel: call.thinkingLevel } } : {}),
			} satisfies GoogleLanguageModelOptions,
		},
		messages: [
			{
				role: 'user',
				content: [
					{ type: 'text', text: call.prompt },
					{ type: 'file', mediaType: call.mediaType, data: call.image },
				],
			},
		],
	})

	return {
		output: result.output,
		inputTokens: result.usage.inputTokens ?? 0,
		outputTokens: result.usage.outputTokens ?? 0,
	}
}
