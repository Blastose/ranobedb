import { jsonArrayFrom, jsonObjectFrom } from 'kysely/helpers/postgres';
import { type InferResult, type ExpressionBuilder, expressionBuilder, Kysely, sql } from 'kysely';
import { RanobeDB } from '#lib/server/db/db.ts';
import type { DB } from '#lib/server/db/dbTypes.ts';
import { type LanguagePriority } from '#lib/server/zod/schema.ts';
import { defaultLangPrio, type UserListStatus } from '#lib/db/dbConsts.ts';
import type { User } from '#lib/server/lucia/lucia.ts';
import { withSeriesTitleCte } from '../series/series';

function titleCaseBuilder(
	eb: ExpressionBuilder<DB, 'book_title' | 'book'>,
	langPrios: LanguagePriority[],
) {
	// Kysely's CaseBuilder is not able to be assigned dynamically in a loop
	// so we need to make it as any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let cb = eb.case() as unknown as any;
	let count = 1;
	const maxCount = 9999;
	for (const prio of langPrios) {
		const conditions = [eb('book_title.lang', '=', prio.lang)];

		if (prio.romaji) {
			conditions.push(eb('book_title.romaji', 'is not', null));
		}

		if (prio.official === 'official') {
			conditions.push(eb('book_title.official', '=', true));
		}

		cb = cb.when(eb.and(conditions)).then(count);
		count++;
	}
	// Fallback to original title if there are no matches
	cb = cb.when('book_title.lang', '=', eb.ref('book.olang')).then(maxCount);
	return cb.else(maxCount + 1).end();
}

function titleHistCaseBuilder(
	eb: ExpressionBuilder<DB, 'book_title_hist' | 'book_hist'>,
	langPrios: LanguagePriority[],
) {
	// Kysely's CaseBuilder is not able to be assigned dynamically in a loop
	// so we need to make it as any
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let cb = eb.case() as unknown as any;
	let count = 1;
	const maxCount = 9999;
	for (const prio of langPrios) {
		const conditions = [eb('book_title_hist.lang', '=', prio.lang)];

		if (prio.romaji) {
			conditions.push(eb('book_title_hist.romaji', 'is not', null));
		}

		if (prio.official === 'official') {
			conditions.push(eb('book_title_hist.official', '=', true));
		}

		cb = cb.when(eb.and(conditions)).then(count);
		count++;
	}
	// Fallback to original title if there are no matches
	cb = cb.when('book_title_hist.lang', '=', eb.ref('book_hist.olang')).then(maxCount);
	return cb.else(maxCount + 1).end();
}

export function withBookTitleCte(langPrios?: LanguagePriority[]) {
	const eb = expressionBuilder<DB, never>();
	return eb
		.selectFrom('book')
		.innerJoin('book_title', 'book_title.book_id', 'book.id')
		.leftJoin('book_title as book_title_orig', (join) =>
			join
				.onRef('book_title_orig.book_id', '=', 'book.id')
				.onRef('book_title_orig.lang', '=', 'book.olang'),
		)
		.distinctOn('book.id')
		.selectAll('book')
		.select(['book_title.lang', 'book_title.romaji', 'book_title.title'])
		.select(['book_title_orig.title as title_orig', 'book_title_orig.romaji as romaji_orig'])
		.orderBy('book.id')
		.orderBy((eb) => titleCaseBuilder(eb, langPrios ?? defaultLangPrio));
}

export function withBookHistTitleCte(langPrios?: LanguagePriority[]) {
	const eb = expressionBuilder<DB, never>();

	return eb
		.selectFrom('book_hist')
		.innerJoin('book_title_hist', 'book_title_hist.change_id', 'book_hist.change_id')
		.leftJoin('book_title_hist as book_title_hist_orig', (join) =>
			join
				.onRef('book_title_hist_orig.change_id', '=', 'book_hist.change_id')
				.onRef('book_title_hist_orig.lang', '=', 'book_hist.olang'),
		)
		.distinctOn('book_hist.change_id')
		.select([
			'book_hist.change_id as id',
			'book_hist.description',
			'book_hist.description_ja',
			'book_hist.image_id',
			'book_hist.c_release_date',
			'book_hist.c_release_dates',
			'book_hist.olang',
		])
		.select(['book_title_hist.lang', 'book_title_hist.romaji', 'book_title_hist.title'])
		.select([
			'book_title_hist_orig.title as title_orig',
			'book_title_hist_orig.romaji as romaji_orig',
		])
		.orderBy('book_hist.change_id')
		.orderBy('id')
		.orderBy((eb) => titleHistCaseBuilder(eb, langPrios ?? defaultLangPrio));
}

export class DBBooks {
	ranobeDB: RanobeDB;

	constructor(ranobeDB: RanobeDB) {
		this.ranobeDB = ranobeDB;
	}

	static fromDB(db: Kysely<DB>, user?: User | null) {
		const ranobeDB = new RanobeDB(db, user);
		return new this(ranobeDB);
	}

	async getBookWithBookSeries(id: number, userId?: string) {
		const [book, book_series] = await Promise.all([
			this.getBook(id).executeTakeFirst(),
			this.getBookSeries(id, userId).executeTakeFirst(),
		]);

		if (!book) {
			return undefined;
		}

		return { book, book_series };
	}

	getBookSeries(id: number, userId?: string) {
		return this.ranobeDB.db
			.with('cte_book_2', () =>
				withBookTitleCte(this.ranobeDB.user?.display_prefs.title_prefs).where((eb) =>
					eb(
						'book.id',
						'in',
						eb
							.selectFrom('series_book')
							.innerJoin(
								'series_book as series_book_2',
								'series_book.series_id',
								'series_book_2.series_id',
							)
							.where('series_book.book_id', '=', id)
							.select('series_book_2.book_id'),
					),
				),
			)
			.with('cte_series', () =>
				withSeriesTitleCte(this.ranobeDB.user?.display_prefs.title_prefs)
					.innerJoin('series_book', 'series_book.series_id', 'series.id')
					.where('series_book.book_id', '=', id),
			)
			.selectFrom('cte_series')
			.select((eb) => [
				jsonArrayFrom(
					eb
						.selectFrom('cte_book_2')
						.select([
							'cte_book_2.id',
							'cte_book_2.title',
							'cte_book_2.title_orig',
							'cte_book_2.romaji',
							'cte_book_2.romaji_orig',
							'cte_book_2.lang',
						])
						.select((eb) =>
							jsonObjectFrom(
								eb
									.selectFrom('image')
									.selectAll('image')
									.whereRef('image.id', '=', 'cte_book_2.c_image_id')
									.limit(1),
							).as('image'),
						)
						.$if(typeof userId === 'string', (qb) =>
							qb.select((eb) =>
								jsonObjectFrom(
									eb
										.selectFrom('user_list_book_label')
										.innerJoin('user_list_label', (join) =>
											join
												.onRef('user_list_book_label.label_id', '=', 'user_list_label.id')
												.onRef('user_list_book_label.user_id', '=', 'user_list_label.user_id')
												.onRef('user_list_book_label.book_id', '=', 'cte_book_2.id'),
										)
										.select('user_list_label.label')
										.where('user_list_label.user_id', '=', String(userId))
										.where('user_list_label.id', '<=', 10)
										.limit(1),
								).as('label'),
							),
						)
						.$if(typeof userId === 'string', (qb) =>
							qb.select((eb) =>
								jsonObjectFrom(
									eb
										.selectFrom('user_list_book')
										.select((eb) => eb(eb.cast<string>('score', 'decimal'), '/', '10').as('score'))
										.whereRef('user_list_book.book_id', '=', 'cte_book_2.id')
										.where('user_list_book.user_id', '=', String(userId))
										.limit(1),
								).as('score'),
							),
						)
						.innerJoin('series_book', 'series_book.book_id', 'cte_book_2.id')
						.whereRef('series_book.series_id', '=', 'cte_series.id')
						.where('cte_book_2.hidden', '=', false)
						.orderBy('series_book.sort_order', 'asc'),
				).as('books'),
				jsonArrayFrom(
					eb
						.selectFrom('tag')
						.innerJoin('series_tag', 'series_tag.tag_id', 'tag.id')
						.whereRef('series_tag.series_id', '=', 'cte_series.id')
						.select(['tag.name', 'tag.ttype', 'tag.id'])
						.orderBy('tag.ttype')
						.orderBy('tag.name'),
				).as('tags'),
			])
			.select([
				'cte_series.title',
				'cte_series.title_orig',
				'cte_series.romaji',
				'cte_series.romaji_orig',
				'cte_series.id',
				'cte_series.lang',
			])
			.$if(typeof userId === 'string', (qb) =>
				qb.select((eb) =>
					jsonObjectFrom(
						eb
							.selectFrom('user_list_series_label')
							.innerJoin('user_list_label', (join) =>
								join
									.onRef('user_list_series_label.label_id', '=', 'user_list_label.id')
									.onRef('user_list_series_label.user_id', '=', 'user_list_label.user_id')
									.onRef('user_list_series_label.series_id', '=', 'cte_series.id'),
							)
							.select('user_list_label.label')
							.where('user_list_label.user_id', '=', String(userId))
							.where('user_list_label.id', '<=', 10)
							.limit(1),
					).as('label'),
				),
			)
			.innerJoin('series_book', 'series_book.series_id', 'cte_series.id')
			.where('series_book.book_id', '=', id)
			.where('cte_series.hidden', '=', false);
	}

	getBook(id: number) {
		return this.ranobeDB.db
			.with('cte_book', () =>
				withBookTitleCte(this.ranobeDB.user?.display_prefs.title_prefs).where('book.id', '=', id),
			)
			.selectFrom('cte_book')
			.select([
				'cte_book.description',
				'cte_book.description_ja',
				'cte_book.id',
				'cte_book.c_image_id',
				'cte_book.lang',
				'cte_book.romaji',
				'cte_book.romaji_orig',
				'cte_book.title',
				'cte_book.title_orig',
				'cte_book.c_release_date',
				'cte_book.c_release_dates',
				'cte_book.olang',
				'cte_book.locked',
				'cte_book.hidden',
			])
			.select((eb) => [
				jsonObjectFrom(
					eb
						.selectFrom('image')
						.selectAll('image')
						.whereRef('image.id', '=', 'cte_book.c_image_id')
						.limit(1),
				).as('image'),
				jsonObjectFrom(
					eb
						.selectFrom('user_list_book')
						.select((eb) => eb(eb.fn.avg('user_list_book.score'), '/', 10).as('score'))
						.select((eb) => eb.fn.count('user_list_book.book_id').as('count'))
						.whereRef('user_list_book.book_id', '=', 'cte_book.id')
						.where('user_list_book.score', 'is not', null)
						.groupBy('user_list_book.book_id')
						.limit(1),
				).as('rating'),
				jsonObjectFrom(
					eb
						.selectFrom('user_book_review')
						.select((eb) => eb.fn.countAll().as('count'))
						.whereRef('user_book_review.book_id', '=', 'cte_book.id')
						.limit(1),
				).as('num_reviews'),
				jsonArrayFrom(
					eb
						.selectFrom((eb) =>
							eb
								.fn('generate_series', [eb.lit(1), eb.lit(10)])
								.$castTo<{ gs: number }>()
								.as('gs'),
						)
						.leftJoin(
							(eb) =>
								eb
									.selectFrom((eb) =>
										eb
											.selectFrom('user_list_book')
											.select((eb) =>
												eb
													.fn('round', [eb(eb.cast('user_list_book.score', 'decimal'), '/', 10)])
													.as('score'),
											)
											.whereRef('user_list_book.book_id', '=', 'cte_book.id')
											.where('user_list_book.score', 'is not', null)
											.as('scores_rounded'),
									)
									.select('scores_rounded.score')
									.select((eb) => eb.fn.count('scores_rounded.score').as('cnt'))
									.groupBy('scores_rounded.score')
									.as('user_score'),
							(join) => join.onRef('user_score.score', '=', 'gs.gs'),
						)
						.orderBy('gs.gs', 'desc')
						.select('gs.gs')
						.select((eb) => eb.fn.coalesce('user_score.cnt', eb.val('0')).as('count')),
				).as('user_stats_score'),
				jsonArrayFrom(
					eb
						.selectFrom('user_list_book')
						.innerJoin('user_list_book_label', (join) =>
							join
								.onRef('user_list_book.book_id', '=', 'user_list_book_label.book_id')
								.onRef('user_list_book_label.user_id', '=', 'user_list_book.user_id')
								.on('user_list_book_label.label_id', '<', 10),
						)
						.whereRef('user_list_book.book_id', '=', 'cte_book.id')
						.groupBy('user_list_book_label.label_id')
						.select('user_list_book_label.label_id')
						.select((eb) => eb.fn.countAll().as('count')),
				).as('user_stats_label'),
				jsonArrayFrom(
					eb
						.selectFrom('book_title')
						.whereRef('book_title.book_id', '=', 'cte_book.id')
						.selectAll('book_title')
						.orderBy('book_title.lang'),
				).as('titles'),
				jsonArrayFrom(
					eb
						.selectFrom('book_edition')
						.whereRef('book_edition.book_id', '=', 'cte_book.id')
						.select([
							'book_edition.book_id',
							'book_edition.eid',
							'book_edition.title',
							'book_edition.lang',
						])
						.select((eb) =>
							jsonArrayFrom(
								eb
									.selectFrom('staff_alias')
									.innerJoin(
										'book_staff_alias',
										'book_staff_alias.staff_alias_id',
										'staff_alias.id',
									)
									.innerJoin('staff', 'staff.id', 'staff_alias.staff_id')
									.where('staff.hidden', '=', false)
									.whereRef('book_staff_alias.eid', '=', 'book_edition.eid')
									.whereRef('book_staff_alias.book_id', '=', 'cte_book.id')
									.select([
										'book_staff_alias.role_type',
										'staff_alias.name',
										'staff_alias.romaji',
										'staff_alias.staff_id',
										'staff_alias.id as staff_alias_id',
										'book_staff_alias.note',
									])
									.orderBy('book_staff_alias.role_type'),
							).as('staff'),
						),
				).as('editions'),
				jsonArrayFrom(
					eb
						.selectFrom('release')
						.innerJoin('release_book', 'release.id', 'release_book.release_id')
						.selectAll('release')
						.$if(this.ranobeDB.user !== null, (qb) =>
							qb.select((eb) =>
								jsonObjectFrom(
									eb
										.selectFrom('user_list_release')
										.select(['user_list_release.release_status'])
										.whereRef('user_list_release.release_id', '=', 'release.id')
										.where('user_list_release.user_id', '=', this.ranobeDB.user?.id || ''),
								).as('user_list_release'),
							),
						)
						.whereRef('release_book.book_id', '=', 'cte_book.id')
						.where('release.hidden', '=', false)
						.orderBy('release.release_date')
						.orderBy('release.format')
						.orderBy((eb) => eb.fn('length', ['release.title']))
						.orderBy('release.title'),
				).as('releases'),
				jsonArrayFrom(
					eb
						.selectFrom('publisher')
						.innerJoin('release_publisher', 'release_publisher.publisher_id', 'publisher.id')
						.innerJoin('release_book', 'release_book.release_id', 'release_publisher.release_id')
						.innerJoin('release', 'release.id', 'release_book.release_id')
						.distinctOn(['publisher.id', 'release.lang', 'release_publisher.publisher_type'])
						.select([
							'publisher.id',
							'publisher.name',
							'publisher.romaji',
							'release_publisher.publisher_type',
							'release.lang',
						])
						.where('release_book.book_id', '=', id)
						.where('publisher.hidden', '=', false)
						.orderBy('release_publisher.publisher_type'),
				).as('publishers'),
			])
			.where('cte_book.id', '=', id);
	}

	getBookHist(id: number, revision?: number) {
		let query = this.ranobeDB.db
			.with('cte_book', () =>
				withBookHistTitleCte(this.ranobeDB.user?.display_prefs.title_prefs)
					.innerJoin('change', 'change.id', 'book_hist.change_id')
					.where('change.item_id', '=', id)
					.where('change.item_name', '=', 'book'),
			)
			.selectFrom('cte_book')
			.innerJoin('change', 'change.id', 'cte_book.id')
			.innerJoin('book as current_book', 'current_book.id', 'change.item_id')
			.select([
				'cte_book.description',
				'cte_book.description_ja',
				'cte_book.id',
				'current_book.c_image_id',
				'cte_book.lang',
				'cte_book.romaji',
				'cte_book.romaji_orig',
				'cte_book.title',
				'cte_book.title_orig',
				'cte_book.c_release_date',
				'cte_book.c_release_dates',
				'cte_book.olang',
				'change.ilock as locked',
				'change.ihid as hidden',
			])
			.select((eb) => [
				jsonObjectFrom(
					eb
						.selectFrom('image')
						.selectAll('image')
						.whereRef('image.id', '=', 'current_book.c_image_id')
						.limit(1),
				).as('image'),
				jsonObjectFrom(
					eb
						.selectFrom('user_list_book')
						.select((eb) => eb(eb.fn.avg('user_list_book.score'), '/', 10).as('score'))
						.select((eb) => eb.fn.count('user_list_book.book_id').as('count'))
						.whereRef('user_list_book.book_id', '=', 'cte_book.id')
						.where('user_list_book.score', 'is not', null)
						.groupBy('user_list_book.book_id')
						.limit(1),
				).as('rating'),
				jsonObjectFrom(
					eb
						.selectFrom('user_book_review')
						.select((eb) => eb.fn.countAll().as('count'))
						.whereRef('user_book_review.book_id', '=', 'cte_book.id')
						.limit(1),
				).as('num_reviews'),
				jsonArrayFrom(
					eb
						.selectFrom((eb) =>
							eb
								.fn('generate_series', [eb.lit(1), eb.lit(10)])
								.$castTo<{ gs: number }>()
								.as('gs'),
						)
						.leftJoin(
							(eb) =>
								eb
									.selectFrom((eb) =>
										eb
											.selectFrom('user_list_book')
											.select((eb) =>
												eb
													.fn('round', [eb(eb.cast('user_list_book.score', 'decimal'), '/', 10)])
													.as('score'),
											)
											.whereRef('user_list_book.book_id', '=', 'cte_book.id')
											.where('user_list_book.score', 'is not', null)
											.as('scores_rounded'),
									)
									.select('scores_rounded.score')
									.select((eb) => eb.fn.count('scores_rounded.score').as('cnt'))
									.groupBy('scores_rounded.score')
									.as('user_score'),
							(join) => join.onRef('user_score.score', '=', 'gs.gs'),
						)
						.orderBy('gs.gs', 'desc')
						.select('gs.gs')
						.select((eb) => eb.fn.coalesce('user_score.cnt', eb.val('0')).as('count')),
				).as('user_stats_score'),
				jsonArrayFrom(
					eb
						.selectFrom('user_list_book')
						.innerJoin('user_list_book_label', (join) =>
							join
								.onRef('user_list_book.book_id', '=', 'user_list_book_label.book_id')
								.onRef('user_list_book_label.user_id', '=', 'user_list_book.user_id')
								.on('user_list_book_label.label_id', '<', 10),
						)
						.whereRef('user_list_book.book_id', '=', 'cte_book.id')
						.groupBy('user_list_book_label.label_id')
						.select('user_list_book_label.label_id')
						.select((eb) => eb.fn.countAll().as('count')),
				).as('user_stats_label'),
				jsonArrayFrom(
					eb
						.selectFrom('book_title_hist')
						.select([
							'book_title_hist.change_id as book_id',
							'book_title_hist.lang',
							'book_title_hist.official',
							'book_title_hist.romaji',
							'book_title_hist.title',
						])
						.whereRef('book_title_hist.change_id', '=', 'cte_book.id')
						.orderBy('book_title_hist.lang'),
				).as('titles'),
				jsonArrayFrom(
					eb
						.selectFrom('book_edition_hist')
						.select([
							'book_edition_hist.change_id as book_id',
							'book_edition_hist.eid',
							'book_edition_hist.title',
							'book_edition_hist.lang',
						])
						.select((eb) =>
							jsonArrayFrom(
								eb
									.selectFrom('staff_alias')
									.innerJoin(
										'book_staff_alias_hist',
										'book_staff_alias_hist.staff_alias_id',
										'staff_alias.id',
									)
									.innerJoin('staff', 'staff.id', 'staff_alias.staff_id')
									.whereRef('book_staff_alias_hist.eid', '=', 'book_edition_hist.eid')
									.whereRef('book_staff_alias_hist.change_id', '=', 'cte_book.id')
									.select([
										'book_staff_alias_hist.role_type',
										'staff_alias.name',
										'staff_alias.romaji',
										'staff_alias.staff_id',
										'staff_alias.id as staff_alias_id',
										'book_staff_alias_hist.note',
									])
									.orderBy('book_staff_alias_hist.role_type'),
							).as('staff'),
						)
						.whereRef('book_edition_hist.change_id', '=', 'cte_book.id'),
				).as('editions'),
				jsonArrayFrom(
					eb
						.selectFrom('release')
						.innerJoin('release_book', 'release.id', 'release_book.release_id')
						.selectAll('release')
						.select((eb) =>
							jsonObjectFrom(
								eb
									.selectFrom('user_list_release')
									.select(['user_list_release.release_status'])
									.whereRef('user_list_release.release_id', '=', 'release.id')
									.where('user_list_release.user_id', '=', this.ranobeDB.user?.id || ''),
							).as('user_list_release'),
						)
						.where('release_book.book_id', '=', id)
						.where('release.hidden', '=', false)
						.orderBy('release.release_date')
						.orderBy('release.format')
						.orderBy((eb) => eb.fn('length', ['release.title']))
						.orderBy('release.title'),
				).as('releases'),
				jsonArrayFrom(
					eb
						.selectFrom('publisher')
						.innerJoin('release_publisher', 'release_publisher.publisher_id', 'publisher.id')
						.innerJoin('release_book', 'release_book.release_id', 'release_publisher.release_id')
						.innerJoin('release', 'release.id', 'release_book.release_id')
						.distinctOn(['publisher.id', 'release.lang', 'release_publisher.publisher_type'])
						.select([
							'publisher.id',
							'publisher.name',
							'publisher.romaji',
							'release_publisher.publisher_type',
							'release.lang',
						])
						.where('release_book.book_id', '=', id)
						.where('publisher.hidden', '=', false)
						.orderBy('release_publisher.publisher_type'),
				).as('publishers'),
			])
			.where('change.item_id', '=', id)
			.where('change.item_name', '=', 'book');

		if (revision) {
			query = query.where('change.revision', '=', revision);
		} else {
			query = query.orderBy('change.revision', 'desc');
		}
		return query;
	}

	getBookEdit(id: number) {
		return this.ranobeDB.db
			.with('cte_book', () => withBookTitleCte(this.ranobeDB.user?.display_prefs.title_prefs))
			.selectFrom('cte_book')
			.select([
				'cte_book.description',
				'cte_book.description_ja',
				'cte_book.id',
				'cte_book.lang',
				'cte_book.romaji',
				'cte_book.romaji_orig',
				'cte_book.title',
				'cte_book.title_orig',
				'cte_book.c_release_date',
				'cte_book.olang',
				'cte_book.locked',
				'cte_book.hidden',
			])
			.select((eb) => [
				jsonArrayFrom(
					eb
						.selectFrom('book_title')
						.whereRef('book_title.book_id', '=', 'cte_book.id')
						.selectAll('book_title')
						.orderBy('book_title.lang'),
				).as('titles'),
				jsonArrayFrom(
					eb
						.selectFrom('book_edition')
						.whereRef('book_edition.book_id', '=', 'cte_book.id')
						.select([
							'book_edition.book_id',
							'book_edition.eid',
							'book_edition.title',
							'book_edition.lang',
						])
						.select((eb) =>
							jsonArrayFrom(
								eb
									.selectFrom('staff_alias')
									.innerJoin(
										'book_staff_alias',
										'book_staff_alias.staff_alias_id',
										'staff_alias.id',
									)
									.innerJoin('staff', 'staff.id', 'staff_alias.staff_id')
									.select([
										'book_staff_alias.role_type',
										'staff_alias.name',
										'staff_alias.romaji',
										'staff_alias.staff_id',
										'staff_alias.id as staff_alias_id',
										'book_staff_alias.note',
									])
									.where('staff.hidden', '=', false)
									.whereRef('book_staff_alias.eid', '=', 'book_edition.eid')
									.whereRef('book_staff_alias.book_id', '=', 'cte_book.id')
									.orderBy('book_staff_alias.role_type'),
							).as('staff'),
						)
						.orderBy('book_edition.eid'),
				).as('editions'),
			])
			.where('cte_book.id', '=', id);
	}

	getBookHistEdit(params: { id: number; revision?: number }) {
		let query = this.ranobeDB.db
			.with('cte_book', () =>
				withBookHistTitleCte(this.ranobeDB.user?.display_prefs.title_prefs)
					.innerJoin('change', 'change.id', 'book_hist.change_id')
					.where('change.item_id', '=', params.id)
					.where('change.item_name', '=', 'book'),
			)
			.selectFrom('cte_book')
			.innerJoin('change', 'change.id', 'cte_book.id')
			.select([
				'cte_book.description',
				'cte_book.description_ja',
				'cte_book.id',
				'cte_book.lang',
				'cte_book.romaji',
				'cte_book.romaji_orig',
				'cte_book.title',
				'cte_book.title_orig',
				'cte_book.c_release_date',
				'cte_book.olang',
				'change.ilock as locked',
				'change.ihid as hidden',
			])
			.select((eb) => [
				jsonArrayFrom(
					eb
						.selectFrom('book_title_hist')
						.whereRef('book_title_hist.change_id', '=', 'cte_book.id')
						.select([
							'book_title_hist.change_id as book_id',
							'book_title_hist.lang',
							'book_title_hist.official',
							'book_title_hist.romaji',
							'book_title_hist.title',
						])
						.orderBy('book_title_hist.lang'),
				).as('titles'),
				jsonArrayFrom(
					eb
						.selectFrom('book_edition_hist')
						.whereRef('book_edition_hist.change_id', '=', 'cte_book.id')
						.select([
							'book_edition_hist.change_id as book_id',
							'book_edition_hist.eid',
							'book_edition_hist.title',
							'book_edition_hist.lang',
						])
						.select((eb) =>
							jsonArrayFrom(
								eb
									.selectFrom('staff_alias')
									.innerJoin(
										'book_staff_alias_hist',
										'book_staff_alias_hist.staff_alias_id',
										'staff_alias.id',
									)
									.innerJoin('staff', 'staff.id', 'staff_alias.staff_id')
									.select([
										'book_staff_alias_hist.role_type',
										'staff_alias.name',
										'staff_alias.romaji',
										'staff_alias.staff_id',
										'staff_alias.id as staff_alias_id',
										'book_staff_alias_hist.note',
									])
									.where('staff.hidden', '=', false)
									.whereRef('book_staff_alias_hist.eid', '=', 'book_edition_hist.eid')
									.whereRef('book_staff_alias_hist.change_id', '=', 'cte_book.id')
									.orderBy('book_staff_alias_hist.role_type'),
							).as('staff'),
						)
						.orderBy('book_edition_hist.eid'),
				).as('editions'),
			])
			.where('change.item_id', '=', params.id)
			.where('change.item_name', '=', 'book');

		if (params.revision) {
			query = query.where('change.revision', '=', params.revision);
		} else {
			query = query.orderBy('change.revision', 'desc');
		}

		return query;
	}

	getBookHistFull(params: { id: number; revision?: number }) {
		let query = this.ranobeDB.db
			.selectFrom('book_hist')
			.innerJoin('change', 'change.id', 'book_hist.change_id')
			.select([
				'book_hist.description',
				'book_hist.description_ja',
				'book_hist.image_id as legacy_image_id',
				'book_hist.olang',
				'change.ilock as locked',
				'change.ihid as hidden',
			])
			.select((eb) => [
				jsonArrayFrom(
					eb
						.selectFrom('book_title_hist')
						.whereRef('book_title_hist.change_id', '=', 'book_hist.change_id')
						.select([
							'book_title_hist.lang',
							'book_title_hist.official',
							'book_title_hist.romaji',
							'book_title_hist.title',
						])
						.orderBy('book_title_hist.lang'),
				).as('titles'),
				jsonArrayFrom(
					eb
						.selectFrom('book_edition_hist')
						.whereRef('book_edition_hist.change_id', '=', 'book_hist.change_id')
						.select(['book_edition_hist.title', 'book_edition_hist.lang'])
						.select((eb) =>
							jsonArrayFrom(
								eb
									.selectFrom('book_staff_alias_hist')
									.leftJoin('staff_alias', 'staff_alias.id', 'book_staff_alias_hist.staff_alias_id')
									// This leftJoinLateral is needed because staff aliases can be deleted
									.leftJoinLateral(
										(eb) =>
											eb
												.selectFrom('staff_alias_hist')
												.innerJoin(
													'change as staff_change',
													'staff_change.id',
													'staff_alias_hist.change_id',
												)
												.select([
													'staff_alias_hist.name',
													'staff_alias_hist.romaji',
													'staff_change.item_id as staff_id',
												])
												.whereRef(
													'staff_alias_hist.aid',
													'=',
													'book_staff_alias_hist.staff_alias_id',
												)
												.where('staff_alias.id', 'is', null)
												.where('staff_change.item_name', '=', 'staff')
												.orderBy('staff_change.revision', 'desc')
												.limit(1)
												.as('deleted_alias'),
										(join) => join.onTrue(),
									)
									.innerJoin('staff', (join) =>
										join.on((eb) =>
											eb(
												'staff.id',
												'=',
												eb.fn.coalesce('staff_alias.staff_id', 'deleted_alias.staff_id'),
											),
										),
									)
									.select([
										'book_staff_alias_hist.role_type',
										'staff.id as staff_id',
										'book_staff_alias_hist.note',
									])
									.select((eb) => [
										eb.fn.coalesce('staff_alias.name', 'deleted_alias.name').$notNull().as('name'),
										eb.fn.coalesce('staff_alias.romaji', 'deleted_alias.romaji').as('romaji'),
									])
									.select('staff.hidden as hidden')
									.whereRef('book_staff_alias_hist.eid', '=', 'book_edition_hist.eid')
									.whereRef('book_staff_alias_hist.change_id', '=', 'book_hist.change_id')
									.orderBy('book_staff_alias_hist.role_type')
									.orderBy('book_staff_alias_hist.staff_alias_id'),
							).as('staff'),
						)
						.orderBy('book_edition_hist.eid'),
				).as('editions'),
			])
			.where('change.item_id', '=', params.id)
			.where('change.item_name', '=', 'book');

		if (params.revision) {
			query = query.where('change.revision', '=', params.revision);
		} else {
			query = query.orderBy('change.revision', 'desc');
		}

		return query;
	}

	getBooks(params?: {
		q?: string | null;
		listStatus?: UserListStatus;
		userId?: string;
		labelIds?: number[];
		isList?: boolean;
	}) {
		let labels = undefined;
		if (params?.labelIds && params?.labelIds.length > 0) {
			labels = params.labelIds;
		}

		const userId = params?.userId;

		return this.ranobeDB.db
			.with('cte_book', () =>
				withBookTitleCte(this.ranobeDB.user?.display_prefs.title_prefs)
					.$if(typeof params?.q === 'string', (qb) =>
						qb.where((eb) =>
							eb(
								'book.id',
								'in',
								eb
									.selectFrom('book_title as bt2')
									.select('bt2.book_id')
									.where((eb) =>
										eb.or([
											eb(eb.val(params?.q), sql.raw('<%'), eb.ref('bt2.title')).$castTo<boolean>(),
											eb(eb.val(params?.q), sql.raw('<%'), eb.ref('bt2.romaji')).$castTo<boolean>(),
										]),
									),
							),
						),
					)
					.$if(Boolean(labels) && params?.listStatus === 'Not in my list', (qb) =>
						qb.where((eb) => eb(eb.val(1), '=', eb.val(2))),
					)
					.$if(Boolean(labels) && Boolean(userId), (qb) =>
						qb
							.innerJoin('user_list_book', (join) =>
								join
									.onRef('user_list_book.book_id', '=', 'book.id')
									.on('user_list_book.user_id', '=', userId!),
							)
							.innerJoin('user_list_book_label', (join) =>
								join
									.onRef('user_list_book_label.book_id', '=', 'book.id')
									.onRef('user_list_book_label.user_id', '=', 'user_list_book.user_id'),
							)
							.innerJoin('user_list_label', (join) =>
								join
									.onRef('user_list_label.user_id', '=', 'user_list_book.user_id')
									.onRef('user_list_label.id', '=', 'user_list_book_label.label_id'),
							)
							.where('user_list_label.id', 'in', labels!),
					)
					.$if(params?.listStatus === 'In my list' && !labels && Boolean(userId), (qb) =>
						qb.innerJoin('user_list_book', (join) =>
							join
								.onRef('user_list_book.book_id', '=', 'book.id')
								.on('user_list_book.user_id', '=', userId!),
						),
					)
					.$if(params?.listStatus === 'Not in my list' && !labels && Boolean(userId), (qb) =>
						qb
							.leftJoin('user_list_book', (join) =>
								join
									.onRef('user_list_book.book_id', '=', 'book.id')
									.on('user_list_book.user_id', '=', userId!),
							)
							.where('user_list_book.book_id', 'is', null),
					),
			)
			.selectFrom('cte_book')
			.select([
				'cte_book.id',
				'cte_book.c_image_id',
				'cte_book.lang',
				'cte_book.romaji',
				'cte_book.romaji_orig',
				'cte_book.title',
				'cte_book.title_orig',
				'cte_book.c_release_date',
				'cte_book.olang',
			])
			.select((eb) =>
				jsonObjectFrom(
					eb
						.selectFrom('image')
						.selectAll('image')
						.whereRef('image.id', '=', 'cte_book.c_image_id')
						.limit(1),
				).as('image'),
			)
			.$if(typeof userId === 'string', (qb) =>
				qb.select((eb) =>
					jsonObjectFrom(
						eb
							.selectFrom('user_list_book_label')
							.innerJoin('user_list_label', (join) =>
								join
									.onRef('user_list_book_label.label_id', '=', 'user_list_label.id')
									.onRef('user_list_book_label.user_id', '=', 'user_list_label.user_id')
									.onRef('user_list_book_label.book_id', '=', 'cte_book.id'),
							)
							.select('user_list_label.label')
							.where('user_list_label.user_id', '=', String(userId))
							.where('user_list_label.id', '<=', 10)
							.limit(1),
					).as('label'),
				),
			)
			.$if(typeof userId === 'string' && Boolean(params?.isList), (qb) =>
				qb
					.innerJoin('user_list_book', (join) =>
						join
							.onRef('user_list_book.book_id', '=', 'cte_book.id')
							.on('user_list_book.user_id', '=', String(userId)),
					)
					.select([
						'user_list_book.added',
						'user_list_book.last_updated',
						'user_list_book.started',
						'user_list_book.finished',
					])
					.select((eb) => eb(eb.cast<string>('score', 'decimal'), '/', '10').as('score')),
			);
	}
}

export type BookOne = InferResult<ReturnType<DBBooks['getBook']>>[number];
export type BookSeries = InferResult<ReturnType<DBBooks['getBookSeries']>>[number];
export type Book = InferResult<ReturnType<DBBooks['getBooks']>>[number];
export type BookEdit = InferResult<ReturnType<DBBooks['getBookEdit']>>[number];
export type BookHistEdit = InferResult<ReturnType<DBBooks['getBookHistEdit']>>[number];
export type BookHistFull = InferResult<ReturnType<DBBooks['getBookHistFull']>>[number];
