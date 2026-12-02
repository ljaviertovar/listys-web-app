'use client'

import { usePathname } from 'next/navigation'
import { ThemeProvider as NextThemesProvider, type ThemeProviderProps } from 'next-themes'

// The landing is printed on thermal paper, which has no dark version: its app pictures and controls stay light with it.
// Forcing the theme leaves the visitor's saved choice untouched, and the app gets it back on the next route.
const LIGHT_ONLY_PATHS = ['/', '/privacy', '/terms']

export function ThemeProvider({ children, forcedTheme, ...props }: ThemeProviderProps) {
	const pathname = usePathname()

	return (
		<NextThemesProvider
			{...props}
			forcedTheme={LIGHT_ONLY_PATHS.includes(pathname) ? 'light' : forcedTheme}
		>
			{children}
		</NextThemesProvider>
	)
}
