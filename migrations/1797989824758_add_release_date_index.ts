import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
	await sql`
CREATE INDEX release_release_date_idx ON public.release USING btree (release_date);
`.execute(db);
}
