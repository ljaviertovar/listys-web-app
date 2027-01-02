import { z } from 'zod'

import { OCR_PAGES } from '@/lib/config/ocr-pipeline'
import { uploadTicketFieldsSchema } from '@/lib/validations/ticket'

// Body of `POST /api/v1/tickets` for the S3 pipeline. The photos themselves never go through the app: the person
// declares how many there are and the SHA-256 of each, and gets one presigned POST per photo back.
export const createReceiptUploadSchema = uploadTicketFieldsSchema
  .extend({
    page_count: z.number().int().min(1, 'Add at least one photo').max(OCR_PAGES.max, `A receipt can have up to ${OCR_PAGES.max} photos`),
    sha256: z.array(z.string().regex(/^[0-9a-f]{64}$/, 'Each checksum must be 64 lowercase hex characters')),
  })
  .superRefine((value, ctx) => {
    if (value.sha256.length !== value.page_count) {
      ctx.addIssue({ code: 'custom', path: ['sha256'], message: 'Send one checksum per photo' })
    } else if (new Set(value.sha256).size !== value.sha256.length) {
      ctx.addIssue({ code: 'custom', path: ['sha256'], message: 'The same photo cannot be added twice' })
    }
  })

export type CreateReceiptUploadInput = z.infer<typeof createReceiptUploadSchema>
