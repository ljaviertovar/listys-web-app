// Non-secret values that differ between environments. Account IDs never go here: they come from the AWS credentials
// that run the deployment, and this repository is public.
export const ENVIRONMENTS = {
	staging: {
		appOrigins: ['https://listys-staging.vercel.app'],
		vercelEnvironment: 'preview',
	},
	prod: {
		appOrigins: ['https://listys.vercel.app'],
		vercelEnvironment: 'production',
	},
} as const

export type EnvironmentName = keyof typeof ENVIRONMENTS

export const VERCEL = {
	team: 'indie-creator',
	project: 'listys-web-app',
} as const

export function parseEnvironment(value: unknown): EnvironmentName {
	if (value === 'staging' || value === 'prod') return value
	throw new Error('Choose the environment with -c env=staging or -c env=prod')
}
