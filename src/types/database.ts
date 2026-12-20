/**
 * The generated database types, corrected where the generator cannot see what the database does.
 * Import `Database` from here; `database.types.ts` is overwritten by `pnpm gen:types`.
 */
import type { Database as Generated } from './database.types'

export type { Json } from './database.types'

type Public = Generated['public']

/** `match_kind` is plain TEXT for the generator; the function only answers these three. */
type MatchRows<F> = F extends { Returns: (infer Row)[] }
	? Omit<F, 'Returns'> & { Returns: (Omit<Row, 'match_kind'> & { match_kind: 'name' | 'alias' | 'none' })[] }
	: never

/** A trigger fills `normalized_name` from `name`, so an insert does not have to send it. */
type NamedByTrigger<T> = T extends { Insert: infer Insert }
	? Omit<T, 'Insert'> & { Insert: Omit<Insert, 'normalized_name'> & { normalized_name?: string } }
	: never

/** Function arguments that accept NULL; the generator types every argument as non-null. */
type NullableArgs<F, Name> = F extends { Args: infer Args }
	? Omit<F, 'Args'> & { Args: { [K in keyof Args]: K extends Name ? Args[K] | null : Args[K] } }
	: never

type TriggerNamedTable = 'base_list_items' | 'shopping_session_items' | 'ticket_items'

type NullableArgNames = {
	assign_ticket_store: 'p_store_id'
	attach_receipt_to_session: 'p_total_amount'
	set_item_usual_store: 'p_store_id'
	spending_summary_by_purchase_date: 'p_purchase_from' | 'p_purchase_to'
	start_shopping_session: 'p_store_id'
}

export type Database = Omit<Generated, 'public'> & {
	public: Omit<Public, 'Tables' | 'Functions'> & {
		Tables: Omit<Public['Tables'], TriggerNamedTable> & {
			[T in TriggerNamedTable]: NamedByTrigger<Public['Tables'][T]>
		}
		Functions: Omit<Public['Functions'], keyof NullableArgNames | 'ticket_item_matches'> & {
			[F in keyof NullableArgNames]: NullableArgs<Public['Functions'][F], NullableArgNames[F]>
		} & {
			ticket_item_matches: MatchRows<Public['Functions']['ticket_item_matches']>
		}
	}
}
