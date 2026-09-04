import { DATABASE_URL } from '$app/env/private';
import { Kysely, PostgresDialect, type Transaction } from 'kysely';
import pkg from 'pg';
const { types, Pool } = pkg;
import type { DB } from '#lib/server/db/dbTypes.ts';
import type { User } from '#lib/server/lucia/lucia.ts';

// Return pg `date` as string instead of JS date
types.setTypeParser(types.builtins.DATE, (value: string) => {
	return value;
});

export const pool = new Pool({ connectionString: DATABASE_URL });
export const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });

export class RanobeDB {
	db: Kysely<DB>;
	user?: User | null;

	constructor(db: Kysely<DB>, user?: User | null) {
		this.db = db;
		this.user = user;
	}

	async runTransaction<T>(callback: (trx: Transaction<DB>) => Promise<T>) {
		if (this.db.isTransaction) {
			return await callback(this.db as Transaction<DB>);
		}

		return await this.db.transaction().execute(callback);
	}
}
