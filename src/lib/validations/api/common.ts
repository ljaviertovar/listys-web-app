import { z } from 'zod'

export const uuidParamsSchema = z.object({
  id: z.string().uuid(),
})

export const groupIdParamsSchema = z.object({
  groupId: z.string().uuid(),
})

export const baseListIdParamsSchema = z.object({
  baseListId: z.string().uuid(),
})

export const itemIdParamsSchema = z.object({
  itemId: z.string().uuid(),
})

export const sessionIdParamsSchema = z.object({
  sessionId: z.string().uuid(),
})

export const ticketIdParamsSchema = z.object({
  ticketId: z.string().uuid(),
})

export const storeIdParamsSchema = z.object({
  storeId: z.string().uuid(),
})

export const storeAliasParamsSchema = z.object({
  storeId: z.string().uuid(),
  aliasId: z.string().uuid(),
})

export const ticketMatchesQuerySchema = z.object({
  base_list_id: z.string({ message: 'Choose a list' }).uuid('Choose a list').optional(),
}).strict()

export const ticketSessionMatchesQuerySchema = z.object({
  shopping_session_id: z.string({ message: 'Choose a trip' }).uuid('Choose a trip'),
}).strict()

export const ticketsQuerySchema = z.object({
  source: z.enum(['direct']).optional(),
}).strict()

export const shoppingSessionsQuerySchema = z.object({
  status: z.enum(['completed', 'active']).optional(),
  view: z.literal('summary').optional(),
})

export const inviteIdParamsSchema = z.object({
  inviteId: z.string().uuid(),
})

export const collaboratorUserIdParamsSchema = z.object({
  userId: z.string().uuid(),
})
