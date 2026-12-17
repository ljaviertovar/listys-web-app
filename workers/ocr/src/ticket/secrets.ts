import { GetParametersCommand, SSMClient } from '@aws-sdk/client-ssm'

export interface WorkerSecrets {
	geminiApiKey: string
	supabaseUrl: string
	supabaseServiceKey: string
}

const NAMES = { geminiApiKey: 'gemini-api-key', supabaseUrl: 'supabase-url', supabaseServiceKey: 'supabase-worker-key' } as const

let cached: Promise<WorkerSecrets> | null = null

/** Read once per Lambda instance: SSM is a network call and the values do not change while the instance lives. */
export function loadWorkerSecrets(prefix = process.env.PARAMETER_PREFIX, client = new SSMClient({})): Promise<WorkerSecrets> {
	if (!prefix) throw new Error('PARAMETER_PREFIX is not set')
	cached ??= (async () => {
		const response = await client.send(new GetParametersCommand({ Names: Object.values(NAMES).map(name => `${prefix}/${name}`), WithDecryption: true }))
		const values = new Map((response.Parameters ?? []).map(parameter => [parameter.Name?.slice(prefix.length + 1), parameter.Value]))
		const read = (name: string) => {
			const value = values.get(name)
			// The name only, never the value.
			if (!value) throw new Error(`SSM parameter ${name} is missing`)
			return value
		}
		return { geminiApiKey: read(NAMES.geminiApiKey), supabaseUrl: read(NAMES.supabaseUrl), supabaseServiceKey: read(NAMES.supabaseServiceKey) }
	})().catch(error => {
		cached = null
		throw error
	})
	return cached
}
