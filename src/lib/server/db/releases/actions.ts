import type { releaseSchema } from '#lib/server/zod/schema.ts';
import type { Infer } from 'sveltekit-superforms';
import { RanobeDB } from '../db';
import type { User } from '#lib/server/lucia/lucia.ts';
import { addChange } from '../change/change';
import { hasVisibilityPerms, permissions } from '#lib/db/permissions.ts';
import { ChangePermissionError } from '../errors/errors';
import { jsonArrayFrom } from 'kysely/helpers/postgres';
import { arrayDiff, arrayIntersection } from '#lib/db/array.ts';
import { sql, type Insertable, type Kysely, type Transaction } from 'kysely';
import type {
	DB,
	ReleaseBook,
	ReleaseBookHist,
	ReleasePublisher,
	ReleasePublisherHist,
} from '#lib/server/db/dbTypes.ts';
import { getTodayAsDateNumber } from '#lib/components/form/release/releaseDate.ts';
import { generateNanoid, resizeImage, saveImageToR2 } from '../images/upload';
import sizeOf from 'image-size';
import { updateBookImageCache } from '../cron/book';

type PendingImageUpload = {
	buff: Buffer<ArrayBufferLike>;
	filename: string;
};

async function resolveReleaseImage(
	trx: Transaction<DB>,
	release: Pick<
		Infer<typeof releaseSchema>,
		'image' | 'image_id' | 'image_id_manual' | 'image_nsfw' | 'remove_image'
	>,
): Promise<{ imageId: number | null | undefined; uploadImage: PendingImageUpload | null }> {
	if (release.image) {
		const imageBuffer = new Uint8Array(await release.image.arrayBuffer());
		const resizedImageBuffer = await resizeImage(imageBuffer);
		const { height, width } = sizeOf(resizedImageBuffer);

		if (!height || !width || height > 2000) {
			throw new Error('Bad image uploaded');
		}

		const insertedImage = await trx
			.insertInto('image')
			.values({
				filename: generateNanoid() + '.jpg',
				height,
				nsfw: release.image_nsfw ?? false,
				spoiler: true,
				width,
			})
			.returning(['image.id', 'image.filename'])
			.executeTakeFirstOrThrow();

		return {
			imageId: insertedImage.id,
			uploadImage: { buff: resizedImageBuffer, filename: insertedImage.filename },
		};
	}

	if (release.image_id_manual) {
		const existingImage = await trx
			.selectFrom('image')
			.where('image.id', '=', release.image_id_manual)
			.select('image.id')
			.executeTakeFirst();

		if (!existingImage) throw new Error('Invalid image id');
		return { imageId: existingImage.id, uploadImage: null };
	}

	return {
		imageId: release.remove_image ? null : release.image_id,
		uploadImage: null,
	};
}

async function sendSeriesNotifications(params: {
	trx: Transaction<DB>;
	release_id: number;
	book_id: number;
}) {
	const { trx, release_id, book_id } = params;
	await trx
		.with('release_to_add', (qb) =>
			qb
				.selectFrom('release')
				.innerJoin('release_book', 'release_book.release_id', 'release.id')
				.innerJoin('series_book', 'series_book.book_id', 'release_book.book_id')
				.innerJoin('user_list_series', 'user_list_series.series_id', 'series_book.series_id')
				.innerJoin('auth_user', 'auth_user.id', 'user_list_series.user_id')
				.innerJoin('series', 'series.id', 'series_book.series_id')
				.innerJoin('book', 'book.id', 'release_book.book_id')
				.where('release.id', '=', release_id)
				.where('book.id', '=', book_id)
				.where('release.hidden', '=', false)
				.where('book.hidden', '=', false)
				.where('series.hidden', '=', false)
				.where('release.release_date', '>=', getTodayAsDateNumber())
				.where('user_list_series.show_upcoming', '=', true)
				.where('user_list_series.notify_book', '=', true)
				.where((eb) =>
					eb.and([
						eb.or([
							eb(
								'release.lang',
								'in',
								eb
									.selectFrom('user_list_series_lang')
									.whereRef('user_list_series_lang.user_id', '=', 'user_list_series.user_id')
									.whereRef('user_list_series_lang.series_id', '=', 'user_list_series.series_id')
									.select('user_list_series_lang.lang'),
							),
							eb(
								eb
									.selectFrom('user_list_series_lang')
									.whereRef('user_list_series_lang.user_id', '=', 'user_list_series.user_id')
									.whereRef('user_list_series_lang.series_id', '=', 'user_list_series.series_id')
									.select((eb) => eb.fn.count('user_list_series_lang.lang').as('count')),
								'=',
								0,
							),
						]),
						eb.or([
							eb(
								'release.format',
								'in',
								eb
									.selectFrom('user_list_series_format')
									.whereRef('user_list_series_format.user_id', '=', 'user_list_series.user_id')
									.whereRef('user_list_series_format.series_id', '=', 'user_list_series.series_id')
									.select('user_list_series_format.format'),
							),
							eb(
								eb
									.selectFrom('user_list_series_format')
									.whereRef('user_list_series_format.user_id', '=', 'user_list_series.user_id')
									.whereRef('user_list_series_format.series_id', '=', 'user_list_series.series_id')
									.select((eb) => eb.fn.count('user_list_series_format.format').as('count')),
								'=',
								0,
							),
						]),
					]),
				)
				.distinctOn(['user_list_series.user_id', 'release.id'])
				.select([
					'user_list_series.user_id',
					'release.title',
					'release.romaji',
					'release.format',
					'release.release_date',
					'release.id as release_id',
					'auth_user.display_prefs',
				])
				.select(
					sql<boolean>`
					coalesce((regexp_match(
						"auth_user"."display_prefs"::text,
						concat('"lang": "', "release"."lang", '", "romaji": (true|false)}')
					))[1], 'true')::boolean`.as('lang_pref_romaji'),
				),
		)
		.insertInto('notification')
		.columns([
			'hidden',
			'is_read',
			'message',
			'notification_type',
			'user_id',
			'url',
			'item_id',
			'item_name',
		])
		.expression((eb) =>
			eb.selectFrom('release_to_add').select((eb) => [
				eb.lit(false).as('hidden'),
				eb.lit(false).as('is_read'),
				eb
					.fn('concat', [
						eb.cast(
							eb
								.case()
								.when(eb.cast(eb.ref('lang_pref_romaji'), 'boolean'), '=', false)
								.then(eb.ref('title'))
								.else(eb.fn.coalesce('romaji', 'title'))
								.end(),
							'text',
						),
						eb.cast(eb.val(' ('), 'text'),
						eb.ref('format'),
						eb.cast(eb.val(') '), 'text'),
						eb.cast(eb.val('has been added to the database. '), 'text'),
						eb
							.case()
							.when(eb(eb.cast('release_to_add.release_date', 'text'), 'not like', '%99%'))
							.then(
								eb.fn<string>('concat', [
									eb.cast(eb.val('It will be released on '), 'text'),
									eb.cast(
										eb.fn('to_char', [
											eb.fn('to_date', [
												eb.cast('release_to_add.release_date', 'text'),
												eb.val('YYYYMMDD'),
											]),
											eb.val('YYYY-MM-DD'),
										]),
										'text',
									),
									eb.cast(eb.val('.'), 'text'),
								]),
							)
							.else('')
							.end(),
					])
					.as('message'),
				eb.val('New related release added').as('notification_type'),
				'release_to_add.user_id',
				eb
					.fn('concat', [
						eb.cast(eb.val('/release/'), 'text'),
						eb.cast('release_to_add.release_id', 'text'),
					])
					.as('url'),
				eb.ref('release_to_add.release_id').as('item_id'),
				eb.val('release').as('item_name'),
			]),
		)
		.execute();
}

async function sendStaffNotifications(params: {
	trx: Transaction<DB>;
	release_id: number;
	book_id: number;
}) {
	const { trx, release_id, book_id } = params;
	await trx
		.with('release_to_add', (qb) =>
			qb
				.selectFrom('release')
				.innerJoin('release_book', 'release_book.release_id', 'release.id')
				.innerJoin('book_staff_alias', 'book_staff_alias.book_id', 'release_book.book_id')
				.innerJoin('staff_alias', 'staff_alias.id', 'book_staff_alias.staff_alias_id')
				.innerJoin('user_list_staff', 'user_list_staff.staff_id', 'staff_alias.staff_id')
				.innerJoin('auth_user', 'auth_user.id', 'user_list_staff.user_id')
				.innerJoin('staff', 'staff.id', 'staff_alias.staff_id')
				.innerJoin('book', 'book.id', 'release_book.book_id')
				.where('release.id', '=', release_id)
				.where('book.id', '=', book_id)
				.where('release.hidden', '=', false)
				.where('book.hidden', '=', false)
				.where('staff.hidden', '=', false)
				.where('release.release_date', '>=', getTodayAsDateNumber())
				.where('user_list_staff.notify_book', '=', true)
				.where((eb) =>
					// Don't send notification if it already exists from the series notification
					eb(
						eb
							.selectFrom('notification')
							.where('notification.item_name', '=', 'release')
							.where('notification.item_id', '=', release_id)
							.where('notification.notification_type', '=', 'New related release added')
							.whereRef('notification.user_id', '=', 'user_list_staff.user_id')
							.select(eb.val(1).as('exists')),
						'is',
						null,
					),
				)
				// Only notify if the release is for the first book in the series and
				// the user has the setting for this toggled on
				.where((eb) =>
					eb.or([
						eb('user_list_staff.only_first_book', '=', false),
						eb.and([
							eb('user_list_staff.only_first_book', '=', true),
							eb(
								eb
									.selectFrom('series')
									.innerJoin('series_book', 'series_book.series_id', 'series.id')
									.whereRef('series_book.book_id', '=', 'book.id')
									.select('series_book.sort_order'),
								'=',
								1,
							),
						]),
					]),
				)
				.where((eb) =>
					eb.and([
						eb.or([
							eb(
								'release.lang',
								'in',
								eb
									.selectFrom('user_list_staff_lang')
									.whereRef('user_list_staff_lang.user_id', '=', 'user_list_staff.user_id')
									.whereRef('user_list_staff_lang.staff_id', '=', 'user_list_staff.staff_id')
									.select('user_list_staff_lang.lang'),
							),
							eb(
								eb
									.selectFrom('user_list_staff_lang')
									.whereRef('user_list_staff_lang.user_id', '=', 'user_list_staff.user_id')
									.whereRef('user_list_staff_lang.staff_id', '=', 'user_list_staff.staff_id')
									.select((eb) => eb.fn.count('user_list_staff_lang.lang').as('count')),
								'=',
								0,
							),
						]),
						eb.or([
							eb(
								'release.format',
								'in',
								eb
									.selectFrom('user_list_staff_format')
									.whereRef('user_list_staff_format.user_id', '=', 'user_list_staff.user_id')
									.whereRef('user_list_staff_format.staff_id', '=', 'user_list_staff.staff_id')
									.select('user_list_staff_format.format'),
							),
							eb(
								eb
									.selectFrom('user_list_staff_format')
									.whereRef('user_list_staff_format.user_id', '=', 'user_list_staff.user_id')
									.whereRef('user_list_staff_format.staff_id', '=', 'user_list_staff.staff_id')
									.select((eb) => eb.fn.count('user_list_staff_format.format').as('count')),
								'=',
								0,
							),
						]),
					]),
				)
				.distinctOn(['user_list_staff.user_id', 'release.id', 'staff.id'])
				.select([
					'user_list_staff.user_id',
					'release.title',
					'release.romaji',
					'release.format',
					'release.release_date',
					'release.id as release_id',
					'auth_user.display_prefs',
					'staff_alias.name as staff_name',
					'staff_alias.romaji as staff_romaji',
				])
				.select(
					sql<boolean>`
					coalesce((regexp_match(
						"auth_user"."display_prefs"::text,
						concat('"lang": "', "release"."lang", '", "romaji": (true|false)}')
					))[1], 'true')::boolean`.as('lang_pref_romaji'),
				),
		)
		.insertInto('notification')
		.columns([
			'hidden',
			'is_read',
			'message',
			'notification_type',
			'user_id',
			'url',
			'item_id',
			'item_name',
		])
		.expression((eb) =>
			eb.selectFrom('release_to_add').select((eb) => [
				eb.lit(false).as('hidden'),
				eb.lit(false).as('is_read'),
				eb
					.fn('concat', [
						eb.cast(
							eb
								.case()
								.when(eb.cast(eb.ref('lang_pref_romaji'), 'boolean'), '=', false)
								.then(eb.ref('title'))
								.else(eb.fn.coalesce('romaji', 'title'))
								.end(),
							'text',
						),
						eb.cast(eb.val(' ('), 'text'),
						eb.ref('format'),
						eb.cast(eb.val(') '), 'text'),
						eb.cast(eb.val('has been added to the database. '), 'text'),
						eb
							.case()
							.when(eb(eb.cast('release_to_add.release_date', 'text'), 'not like', '%99%'))
							.then(
								eb.fn<string>('concat', [
									eb.cast(eb.val('It will be released on '), 'text'),
									eb.cast(
										eb.fn('to_char', [
											eb.fn('to_date', [
												eb.cast('release_to_add.release_date', 'text'),
												eb.val('YYYYMMDD'),
											]),
											eb.val('YYYY-MM-DD'),
										]),
										'text',
									),
									eb.cast(eb.val('.'), 'text'),
								]),
							)
							.else('')
							.end(),
					])
					.as('message'),
				eb
					.fn('concat', [
						eb.cast(eb.val('New release by '), 'text'),
						eb.cast(
							eb
								.case()
								.when(eb.ref('display_prefs', '->>').key('names'), '=', 'native')
								.then(eb.ref('staff_name'))
								.when(eb.ref('display_prefs', '->>').key('names'), '=', 'romaji')
								.then(eb.fn.coalesce('staff_romaji', 'staff_name'))
								.end(),
							'text',
						),
						eb.cast(eb.val(' added'), 'text'),
					])
					.as('notification_type'),
				'release_to_add.user_id',
				eb
					.fn('concat', [
						eb.cast(eb.val('/release/'), 'text'),
						eb.cast('release_to_add.release_id', 'text'),
					])
					.as('url'),
				eb.ref('release_to_add.release_id').as('item_id'),
				eb.val('release').as('item_name'),
			]),
		)
		.execute();
}

export class DBReleaseActions {
	ranobeDB: RanobeDB;

	constructor(ranobeDB: RanobeDB) {
		this.ranobeDB = ranobeDB;
	}

	static fromDB(db: Kysely<DB>) {
		const ranobeDB = new RanobeDB(db);
		return new this(ranobeDB);
	}

	async editRelease(data: { release: Infer<typeof releaseSchema>; id: number }, user: User) {
		const uploadImage = await this.ranobeDB.runTransaction(async (trx) => {
			const currentRelease = await trx
				.selectFrom('release')
				.selectAll('release')
				.select((eb) => [
					jsonArrayFrom(
						eb
							.selectFrom('publisher')
							.innerJoin('release_publisher', 'release_publisher.publisher_id', 'publisher.id')
							.whereRef('release_publisher.release_id', '=', 'release.id')
							.select(['publisher.name', 'publisher_type', 'publisher.id']),
					).as('publishers'),
					jsonArrayFrom(
						eb
							.selectFrom('book')
							.innerJoin('release_book', (join) =>
								join
									.onRef('release_book.book_id', '=', 'book.id')
									.onRef('release_book.release_id', '=', 'release.id'),
							)
							.select(['book.id', 'release_book.rtype']),
					).as('books'),
				])
				.where('release.id', '=', data.id)
				.executeTakeFirstOrThrow();

			const userHasVisibilityPerms = hasVisibilityPerms(user);
			const hidden = userHasVisibilityPerms ? data.release.hidden : currentRelease.hidden;
			const locked = userHasVisibilityPerms
				? data.release.hidden || data.release.locked
				: currentRelease.locked;

			if (currentRelease.hidden || currentRelease.locked) {
				if (!userHasVisibilityPerms) {
					throw new ChangePermissionError('');
				}
			}

			const change = await addChange(
				trx,
				{
					comments: data.release.comment,
					hidden,
					locked,
					item_id: data.id,
					item_name: 'release',
				},
				user,
			);

			const { imageId, uploadImage } = await resolveReleaseImage(trx, data.release);

			await trx
				.updateTable('release')
				.set({
					image_id: imageId,
					hidden,
					locked,
					description: data.release.description ?? '',
					format: data.release.format,
					isbn13: data.release.isbn13 ?? null,
					lang: data.release.lang,
					pages: data.release.pages ?? null,
					duration: data.release.duration ?? null,
					release_date: data.release.release_date,
					romaji: data.release.romaji ?? null,
					title: data.release.title,
					amazon: data.release.amazon ?? null,
					bookwalker: data.release.bookwalker ?? null,
					rakuten: data.release.rakuten ?? null,
					website: data.release.website ?? null,
				})
				.where('release.id', '=', data.id)
				.executeTakeFirstOrThrow();
			await trx
				.insertInto('release_hist')
				.values({
					change_id: change.change_id,
					image_id: imageId,
					description: data.release.description ?? '',
					format: data.release.format,
					isbn13: data.release.isbn13,
					lang: data.release.lang,
					pages: data.release.pages,
					duration: data.release.duration,
					release_date: data.release.release_date,
					romaji: data.release.romaji,
					title: data.release.title,
					amazon: data.release.amazon,
					bookwalker: data.release.bookwalker,
					rakuten: data.release.rakuten,
					website: data.release.website,
				})
				.executeTakeFirstOrThrow();

			// release_book_hist
			// add all
			const release_book_hist = data.release.books.map((item) => {
				return {
					change_id: change.change_id,
					rtype: item.rtype,
					book_id: item.id,
				};
			}) satisfies Insertable<ReleaseBookHist>[];
			if (release_book_hist.length > 0) {
				await trx.insertInto('release_book_hist').values(release_book_hist).execute();
			}

			// release_book
			const booksCurrentDiff = arrayDiff(currentRelease.books, data.release.books);
			if (booksCurrentDiff.length > 0) {
				await trx
					.deleteFrom('release_book')
					.where(
						'book_id',
						'in',
						booksCurrentDiff.map((item) => item.id),
					)
					.where('release_book.release_id', '=', data.id)
					.execute();
			}
			const booksToUpdate = arrayIntersection(data.release.books, currentRelease.books);
			for (const item of booksToUpdate) {
				await trx
					.updateTable('release_book')
					.set({
						rtype: item.rtype,
					})
					.where('release_book.release_id', '=', data.id)
					.where('release_book.book_id', '=', item.id)
					.execute();
			}
			const booksNewDiff = arrayDiff(data.release.books, currentRelease.books);
			const release_book_add = booksNewDiff.map((item) => {
				return { book_id: item.id, release_id: data.id, rtype: item.rtype };
			}) satisfies Insertable<ReleaseBook>[];
			if (release_book_add.length > 0) {
				await trx.insertInto('release_book').values(release_book_add).execute();
			}

			// release_publisher_hist
			// add all
			const release_publisher_hist = data.release.publishers.map((item) => {
				return {
					change_id: change.change_id,
					publisher_id: item.id,
					publisher_type: item.publisher_type,
				};
			}) satisfies Insertable<ReleasePublisherHist>[];
			if (release_publisher_hist.length > 0) {
				await trx.insertInto('release_publisher_hist').values(release_publisher_hist).execute();
			}

			// release_publisher
			// TODO We used to use the arrayDiff and arrayIntersection functions to only add/update/delete the changed entries
			// but it doesn't really work here since the pk is (release_id, publisher_id, and publisher_type)
			// so its simplier to just delete everything and add it again.
			await trx
				.deleteFrom('release_publisher')
				.where('release_publisher.release_id', '=', data.id)
				.execute();
			const release_publisher_add = data.release.publishers.map((item) => {
				return { publisher_id: item.id, publisher_type: item.publisher_type, release_id: data.id };
			}) satisfies Insertable<ReleasePublisher>[];
			if (release_publisher_add.length > 0) {
				await trx.insertInto('release_publisher').values(release_publisher_add).execute();
			}

			await updateBookImageCache(trx, [
				...currentRelease.books.map((book) => book.id),
				...data.release.books.map((book) => book.id),
			]);

			return uploadImage;
		});

		if (uploadImage) {
			await saveImageToR2(uploadImage.filename, uploadImage.buff);
		}
	}

	async addRelease(data: { release: Infer<typeof releaseSchema> }, user: User) {
		const res = await this.ranobeDB.runTransaction(async (trx) => {
			const canChangeVisibility = permissions[user.role].includes('visibility');
			const hidden = canChangeVisibility ? data.release.hidden : false;
			const locked = canChangeVisibility ? data.release.hidden || data.release.locked : false;

			const { imageId, uploadImage } = await resolveReleaseImage(trx, data.release);

			const insertedRelease = await trx
				.insertInto('release')
				.values({
					image_id: imageId,
					hidden,
					locked,
					description: data.release.description ?? '',
					format: data.release.format,
					isbn13: data.release.isbn13,
					lang: data.release.lang,
					pages: data.release.pages,
					duration: data.release.duration,
					release_date: data.release.release_date,
					romaji: data.release.romaji,
					title: data.release.title,
					amazon: data.release.amazon,
					bookwalker: data.release.bookwalker,
					rakuten: data.release.rakuten,
					website: data.release.website,
				})
				.returning('release.id')
				.executeTakeFirstOrThrow();

			const change = await addChange(
				trx,
				{
					comments: data.release.comment,
					hidden,
					locked,
					item_id: insertedRelease.id,
					item_name: 'release',
				},
				user,
			);
			await trx
				.insertInto('release_hist')
				.values({
					change_id: change.change_id,
					image_id: imageId,
					description: data.release.description ?? '',
					format: data.release.format,
					isbn13: data.release.isbn13,
					lang: data.release.lang,
					pages: data.release.pages,
					duration: data.release.duration,
					release_date: data.release.release_date,
					romaji: data.release.romaji,
					title: data.release.title,
					amazon: data.release.amazon,
					bookwalker: data.release.bookwalker,
					rakuten: data.release.rakuten,
					website: data.release.website,
				})
				.executeTakeFirstOrThrow();

			// release_book
			const release_book_add = data.release.books.map((item) => {
				return { book_id: item.id, release_id: insertedRelease.id, rtype: item.rtype };
			}) satisfies Insertable<ReleaseBook>[];
			if (release_book_add.length > 0) {
				await trx.insertInto('release_book').values(release_book_add).execute();

				if (user.role === 'admin') {
					// Release added notifications
					for (const rba of release_book_add) {
						await sendSeriesNotifications({
							trx,
							book_id: rba.book_id,
							release_id: rba.release_id,
						});
						await sendStaffNotifications({ trx, book_id: rba.book_id, release_id: rba.release_id });
					}
				}
			}
			const release_book_add_hist = data.release.books.map((item) => {
				return { book_id: item.id, change_id: change.change_id, rtype: item.rtype };
			}) satisfies Insertable<ReleaseBookHist>[];
			if (release_book_add.length > 0) {
				await trx.insertInto('release_book_hist').values(release_book_add_hist).execute();
			}
			// release_publisher
			const release_publisher_add = data.release.publishers.map((item) => {
				return {
					publisher_id: item.id,
					publisher_type: item.publisher_type,
					release_id: insertedRelease.id,
				};
			}) satisfies Insertable<ReleasePublisher>[];
			if (release_publisher_add.length > 0) {
				await trx.insertInto('release_publisher').values(release_publisher_add).execute();
			}
			const release_publisher_add_hist = data.release.publishers.map((item) => {
				return {
					publisher_id: item.id,
					publisher_type: item.publisher_type,
					change_id: change.change_id,
				};
			}) satisfies Insertable<ReleasePublisherHist>[];
			if (release_publisher_add.length > 0) {
				await trx.insertInto('release_publisher_hist').values(release_publisher_add_hist).execute();
			}

			await updateBookImageCache(
				trx,
				data.release.books.map((book) => book.id),
			);

			return { id: insertedRelease.id, uploadImage };
		});

		if (res.uploadImage) {
			await saveImageToR2(res.uploadImage.filename, res.uploadImage.buff);
		}

		return res.id;
	}
}
