import type { Metadata } from 'next'

import { LegalPage } from '@/components/marketing'
import { LEGAL_PRIVACY } from '@/data/constants'

export const metadata: Metadata = { title: 'Privacy Policy - Listys' }

export default function PrivacyPage() {
	return <LegalPage document={LEGAL_PRIVACY} />
}
