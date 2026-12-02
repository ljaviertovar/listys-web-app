import type { Metadata } from 'next'

import { LegalPage } from '@/components/marketing'
import { LEGAL_TERMS } from '@/data/constants'

export const metadata: Metadata = { title: 'Terms of Use - Listys' }

export default function TermsPage() {
	return <LegalPage document={LEGAL_TERMS} />
}
