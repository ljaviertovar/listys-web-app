'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, Loading03Icon } from '@hugeicons/core-free-icons'

import { createClient } from '@/lib/supabase/client'
import { signInSchema, signUpSchema, MIN_PASSWORD_LENGTH, type SignInInput } from '@/lib/validations/auth'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField, Perforation } from '@/components/commons'

import { AuthModeSwitch } from './auth-mode-switch'
import { AuthPasswordInput } from './auth-password-input'
import GoogleButtonSignin from './google-button-signin'
import { AUTH_COPY, type AuthMode } from './helpers/auth-copy'
import { describeAuthError } from './helpers/describe-auth-error'

/** The sign-in and sign-up form: mode switch, Google, email and password with their errors, and the terms line. */
/** `next` must already be a safe in-app path (see `safeNextPath`). */
export function AuthForm({ mode, next = '/dashboard', callbackFailed }: {
	mode: AuthMode
	next?: string
	callbackFailed?: boolean
}) {
	const router = useRouter()
	const copy = AUTH_COPY[mode]
	const isSignUp = mode === 'signup'
	const [serverError, setServerError] = useState<string | null>(
		callbackFailed ? 'This sign-in link couldn’t be completed. Open the confirmation link in the browser you signed up with, or try signing in again.' : null,
	)

	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<SignInInput>({
		resolver: zodResolver(isSignUp ? signUpSchema : signInSchema),
		defaultValues: { email: '', password: '' },
	})

	const onSubmit = async (values: SignInInput) => {
		setServerError(null)

		try {
			const supabase = createClient()
			const { data, error } = isSignUp
				? await supabase.auth.signUp({
						...values,
						options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
					})
				: await supabase.auth.signInWithPassword(values)

			if (error) throw error
			if (isSignUp && !data.session) {
				toast.info('Check your email', {
					description: 'If a confirmation email was sent, open its link in this browser to finish signing up.',
					duration: 12000,
					closeButton: true,
					id: 'signup-email-confirmation',
				})
				return
			}

			router.push(next)
			router.refresh()
		} catch (error: unknown) {
			setServerError(
				describeAuthError(
					error instanceof Error ? error.message : undefined,
					isSignUp
						? 'We couldn’t create your account. Check your details and try again.'
						: 'We couldn’t sign you in. Check your connection and try again.',
				),
			)
		}
	}

	return (
		<form
			data-testid='auth-form'
			noValidate
			onSubmit={handleSubmit(onSubmit)}
			className='grid gap-5'
		>
			<AuthModeSwitch mode={mode} />

			{/* On a phone the title lives in the photo header above the sheet. */}
			<div className='hidden lg:block'>
				<h1 className='font-display text-5xl leading-[0.98] font-extrabold tracking-[-0.04em] text-balance text-paper-ink dark:text-foreground'>
					{copy.title}
				</h1>
				<p className='mt-3 text-base leading-normal text-paper-text dark:text-muted-foreground'>{copy.lead}</p>
			</div>

			{serverError ? (
				<Alert
				variant='destructive'
					data-testid='auth-error'
				>
					<HugeiconsIcon
						icon={AlertCircleIcon}
						strokeWidth={1.8}
						aria-hidden='true'
						className='size-4.5'
					/>
					<AlertDescription>{serverError}</AlertDescription>
				</Alert>
			) : null}

			<GoogleButtonSignin
				typeSubmit={mode}
				callbackUrl={next}
				disabled={isSubmitting}
				onError={() => setServerError('We couldn’t open Google sign-in. Try again.')}
			/>

			<div className='flex items-center gap-2.5'>
				<Perforation
					testId='auth-divider-start'
					className='flex-1'
				/>
				<span className='font-mono text-[11px] leading-tight tracking-[0.1em] text-paper-muted uppercase dark:text-muted-foreground'>
					{copy.dividerLabel}
				</span>
				<Perforation
					testId='auth-divider-end'
					className='flex-1'
				/>
			</div>

			<div className='grid gap-4'>
				<FormField
					htmlFor='email'
					label='Email address'
					error={errors.email?.message}
					testId='auth-email-field'
					labelStyle='mono'
				>
					<Input
						{...register('email')}
						id='email'
						type='email'
						autoComplete='email'
						placeholder='name@example.com'
						size='lg'
						variant='on-paper'
						disabled={isSubmitting}
						aria-invalid={errors.email ? true : undefined}
						aria-describedby={errors.email ? 'email-error' : undefined}
					/>
				</FormField>
				<FormField
					htmlFor='password'
					label='Password'
					hint={isSignUp ? `Must be at least ${MIN_PASSWORD_LENGTH} characters long` : undefined}
					error={errors.password?.message}
					testId='auth-password-field'
					labelStyle='mono'
				>
					<AuthPasswordInput
						{...register('password')}
						id='password'
						autoComplete={isSignUp ? 'new-password' : 'current-password'}
						placeholder='••••••••••••'
						disabled={isSubmitting}
						aria-invalid={errors.password ? true : undefined}
						aria-describedby={errors.password ? 'password-error' : isSignUp ? 'password-hint' : undefined}
					/>
				</FormField>
			</div>

			<Button
				type='submit'
				variant='cta'
				size='xl'
				disabled={isSubmitting}
				className='w-full'
			>
				{isSubmitting ? (
					<>
						<HugeiconsIcon
							icon={Loading03Icon}
							strokeWidth={2}
							className='animate-spin motion-reduce:animate-none'
						/>
						{copy.submittingLabel}
					</>
				) : (
					copy.submitLabel
				)}
			</Button>

		</form>
	)
}
