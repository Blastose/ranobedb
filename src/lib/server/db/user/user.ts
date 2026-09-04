import type { DB, UserListLabel } from '#lib/server/db/dbTypes.ts';
import {
	defaultBehaviorSettings,
	defaultDisplayPrefs,
	defaultUserListLabels,
} from '#lib/db/dbConsts.ts';
import type { Insertable, Kysely, Transaction } from 'kysely';
import type { BehaviorSettings, DisplayPrefs } from '#lib/server/zod/schema.ts';
import { deletedUser } from './ranobebot';
import type { User } from '#lib/server/lucia/lucia.ts';
import { hashPassword } from '#lib/server/password/hash.ts';

export async function insertDefaultUserListLabels(trx: Transaction<DB>, userId: string) {
	const defaultUserListLabelValues = defaultUserListLabels.map((v, i) => {
		return {
			...v,
			private: false,
			user_id: userId,
			sort_order: i - 11,
		};
	}) satisfies Insertable<UserListLabel>[];
	await trx
		.insertInto('user_list_label')
		.values(defaultUserListLabelValues)
		.onConflict((oc) => oc.columns(['user_id', 'id']).doNothing())
		.execute();
}

export class DBUsers {
	db: Kysely<DB>;

	constructor(db: Kysely<DB>) {
		this.db = db;
	}

	async createUser(user: { email: string; password: string; username: string; id: string }) {
		const hashed_password = await hashPassword(user.password);

		return await this.db.transaction().execute(async (trx) => {
			const createdUser = await trx
				.insertInto('auth_user')
				.values({
					username: user.username,
					username_lowercase: user.username.toLowerCase(),
					id: user.id,
				})
				.returningAll()
				.executeTakeFirstOrThrow();
			await trx
				.insertInto('auth_user_credentials')
				.values({
					email: user.email.toLowerCase(),
					hashed_password: hashed_password,
					user_id: user.id,
				})
				.execute();

			await insertDefaultUserListLabels(trx, user.id);

			await trx.insertInto('user_list_settings').values({ user_id: user.id }).execute();

			return createdUser;
		});
	}

	async getEmail(userId: string) {
		return await this.db
			.selectFrom('auth_user_credentials')
			.select(['email', 'email_verified'])
			.where('auth_user_credentials.user_id', '=', userId)
			.executeTakeFirstOrThrow();
	}

	async getUserByEmail(email: string) {
		return await this.db
			.selectFrom('auth_user')
			.innerJoin('auth_user_credentials', 'auth_user.id', 'auth_user_credentials.user_id')
			.where('auth_user_credentials.email', '=', email.toLowerCase())
			.selectAll()
			.executeTakeFirst();
	}

	async getUserByUsername(username: string) {
		return await this.db
			.selectFrom('auth_user')
			.innerJoin('auth_user_credentials', 'auth_user.id', 'auth_user_credentials.user_id')
			.where('auth_user.username_lowercase', '=', username.toLowerCase())
			.selectAll()
			.executeTakeFirst();
	}

	async getUserByPat(token: string): Promise<User | null> {
		const record = await this.db
			.selectFrom('auth_user')
			.innerJoin(
				'auth_user_personal_access_token',
				'auth_user.id',
				'auth_user_personal_access_token.user_id',
			)
			.leftJoin('profile_image', 'auth_user.profile_image_id', 'profile_image.id')
			.select([
				'auth_user.id',
				'auth_user.username',
				'auth_user.id_numeric',
				'auth_user.role',
				'auth_user.display_prefs',
				'auth_user.behavior_settings',
				'profile_image.filename as profile_image_filename',
				'auth_user.private',
			])
			.where('auth_user_personal_access_token.personal_access_token', '=', token)
			.executeTakeFirst();

		if (!record) {
			return null;
		}

		return {
			id: record.id,
			username: record.username,
			id_numeric: record.id_numeric,
			role: record.role,
			display_prefs: record.display_prefs,
			behavior_settings: record.behavior_settings,
			profile_image_filename: record.profile_image_filename,
			private: record.private,
		};
	}

	async getUserFull(usernameemail: string) {
		if (usernameemail.includes('@')) {
			return await this.getUserByEmail(usernameemail);
		} else {
			return await this.getUserByUsername(usernameemail);
		}
	}

	async getUserByIdNumbericSafe(id_numeric: number) {
		return await this.db
			.selectFrom('auth_user')
			.where('auth_user.id_numeric', '=', id_numeric)
			.select([
				'auth_user.id_numeric',
				'auth_user.username',
				'auth_user.joined',
				'auth_user.id',
				'auth_user.role',
				'auth_user.private',
			])
			.executeTakeFirst();
	}

	transformUserToSafeUser(user: User & { joined: Date }): SafeUser {
		return {
			id: user.id,
			id_numeric: user.id_numeric,
			joined: user.joined,
			username: user.username,
			role: user.role,
			private: user.private,
		};
	}

	async changeUsername(params: { userId: string; newUsername: string }) {
		await this.db
			.updateTable('auth_user')
			.set({
				username: params.newUsername,
				username_lowercase: params.newUsername.toLowerCase(),
			})
			.where('auth_user.id', '=', params.userId)
			.execute();
	}

	async changePassword(params: { userId: string; newPassword: string }) {
		const hashed_password = await hashPassword(params.newPassword);

		await this.db.transaction().execute(async (trx) => {
			await trx
				.updateTable('auth_user_credentials')
				.set({
					hashed_password,
				})
				.where('auth_user_credentials.user_id', '=', params.userId)
				.execute();
		});
	}

	async updateDisplayPrefs(params: { userId: string; displayPrefs: DisplayPrefs }) {
		await this.db
			.updateTable('auth_user')
			.set({
				display_prefs: JSON.stringify(params.displayPrefs),
			})
			.where('auth_user.id', '=', params.userId)
			.execute();
	}

	async updateBehaviorSettings(params: { userId: string; behaviorSettings: BehaviorSettings }) {
		await this.db
			.updateTable('auth_user')
			.set({
				behavior_settings: JSON.stringify(params.behaviorSettings),
			})
			.where('auth_user.id', '=', params.userId)
			.execute();
	}

	async getListPrefs(userId: string, trx?: Transaction<DB>) {
		if (trx) {
			return await trx
				.selectFrom('user_list_settings')
				.select(['default_series_settings', 'default_book_settings', 'default_release_settings'])
				.where('user_id', '=', userId)
				.executeTakeFirstOrThrow();
		}

		return await this.db
			.selectFrom('user_list_settings')
			.select(['default_series_settings', 'default_book_settings', 'default_release_settings'])
			.where('user_id', '=', userId)
			.executeTakeFirstOrThrow();
	}

	async deleteUser(params: { userId: string }) {
		await this.db.transaction().execute(async (trx) => {
			await trx.deleteFrom('user_list_settings').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_book_label').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_book').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_series_label').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_series_lang').where('user_id', '=', params.userId).execute();
			await trx
				.deleteFrom('user_list_series_format')
				.where('user_id', '=', params.userId)
				.execute();
			await trx.deleteFrom('user_list_series').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_label').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_release').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_publisher').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_staff_format').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_staff_lang').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_list_staff').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_book_review').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('user_series_review').where('user_id', '=', params.userId).execute();
			await trx
				.deleteFrom('email_verification_code')
				.where('user_id', '=', params.userId)
				.execute();
			await trx
				.updateTable('change')
				.set({ user_id: deletedUser.id })
				.where('user_id', '=', params.userId)
				.execute();
			await trx.deleteFrom('notification').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('saved_filter').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('auth_session').where('user_id', '=', params.userId).execute();
			await trx.deleteFrom('auth_user_credentials').where('user_id', '=', params.userId).execute();
			const result = await trx
				.deleteFrom('auth_user')
				.where('id', '=', params.userId)
				.executeTakeFirst();
			if (Number(result.numDeletedRows) > 1) {
				throw new Error('Attempted to delete multiple users; rolling back...');
			}
		});
	}
}

export type SafeUser = NonNullable<Awaited<ReturnType<DBUsers['getUserByIdNumbericSafe']>>>;

export const ranobeBot = {
	id: 'RanobeBot',
	id_numeric: 1,
	role: 'admin',
	display_prefs: defaultDisplayPrefs,
	behavior_settings: defaultBehaviorSettings,
	username: 'RanobeBot',
	private: false,
} satisfies User;
