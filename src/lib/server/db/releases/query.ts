import { releaseFiltersObjSchema, releaseFiltersSchema } from '#lib/server/zod/schema.ts';
import { superValidate, type Infer, type SuperValidated } from 'sveltekit-superforms';
import { DBReleases } from './releases';
import { sql, type Kysely } from 'kysely';
import type { DB } from '../dbTypes';
import type { User } from '#lib/server/lucia/lucia.ts';
import { paginationBuilderExecuteWithCount } from '../dbHelpers';
import { zod4 } from 'sveltekit-superforms/adapters';
import { dateStringToNumber } from '#lib/components/form/release/releaseDate.ts';
import { normalizeTitle } from '#lib/utils/title.ts';
import { jsonBuildObject, jsonObjectFrom } from 'kysely/helpers/postgres';
import { withBookTitleCte } from '../books/books';

interface ReleaseQueryParams {
	q: string | undefined | null;
	db: Kysely<DB>;
	listUser: Pick<User, 'id'> | null;
	currentUser: User | null;
	form: SuperValidated<Infer<typeof releaseFiltersSchema>>;
}

function buildFilteredReleases(params: ReleaseQueryParams, page: 'home' | 'releases') {
	const { db, listUser, currentUser, form } = params;
	const q = normalizeTitle(params.q);
	const useQuery = Boolean(q);
	const { list, l: releaseStatuses } = form.data;

	let query = DBReleases.fromDB(db, currentUser)
		.getReleasesWithImage()
		.where('release.hidden', '=', false);

	if (q) {
		query = query.where((eb) => {
			const titleMatch = eb.and([
				eb.or([
					eb(eb.val(q), sql.raw('<%'), eb.ref('release.title')).$castTo<boolean>(),
					eb(eb.val(q), sql.raw('<%'), eb.ref('release.romaji')).$castTo<boolean>(),
				]),
				eb(
					eb.fn<number>('greatest', [
						eb.fn('word_similarity', [eb.val(q), eb.ref('release.title')]),
						eb.fn('word_similarity', [eb.val(q), eb.ref('release.romaji')]),
					]),
					'>',
					0.3,
				),
			]);
			if (q.startsWith('978') || (q.startsWith('979') && !isNaN(Number(q)))) {
				return eb.or([titleMatch, eb('release.isbn13', '=', q.trim().replaceAll('-', ''))]);
			}
			return titleMatch;
		});
	}

	if (form.data.rl.length) {
		query = query.where('release.lang', 'in', form.data.rl);
	}

	if (form.data.rf.length) {
		query = query.where('release.format', 'in', form.data.rf);
	}

	if (form.data.p.length) {
		const publisherReleases = db
			.selectFrom('release_publisher')
			.select('release_id')
			.where('publisher_id', 'in', form.data.p)
			.$if(form.data.pl === 'and', (qb) =>
				qb
					.groupBy('release_id')
					.having((eb) => eb.fn.count('publisher_id').distinct(), '=', form.data.p.length),
			);
		query = query.where('release.id', 'in', publisherReleases);
	}

	if (listUser && (list !== 'Any' || releaseStatuses.length)) {
		query = query
			.leftJoin('user_list_release', (join) =>
				join
					.onRef('user_list_release.release_id', '=', 'release.id')
					.on('user_list_release.user_id', '=', listUser.id),
			)
			.$if(list === 'In my list', (qb) => qb.where('user_list_release.release_id', 'is not', null))
			.$if(list === 'Not in my list', (qb) => qb.where('user_list_release.release_id', 'is', null))
			.$if(releaseStatuses.length > 0, (qb) =>
				qb.where('user_list_release.release_status', 'in', releaseStatuses),
			);
	}

	if (listUser && form.data.inUpcoming) {
		query = query.where((eb) =>
			eb.exists(
				eb
					.selectFrom('release_book')
					.innerJoin('series_book', 'series_book.book_id', 'release_book.book_id')
					.innerJoin('user_list_series', 'user_list_series.series_id', 'series_book.series_id')
					.innerJoin('series', 'series.id', 'series_book.series_id')
					.innerJoin('book', 'book.id', 'release_book.book_id')
					.select('release_book.release_id')
					.whereRef('release_book.release_id', '=', 'release.id')
					.where('book.hidden', '=', false)
					.where('series.hidden', '=', false)
					.where('user_list_series.user_id', '=', listUser.id)
					.where('user_list_series.show_upcoming', '=', true)
					.where((eb) => {
						const languages = eb
							.selectFrom('user_list_series_lang')
							.whereRef('user_list_series_lang.user_id', '=', 'user_list_series.user_id')
							.whereRef('user_list_series_lang.series_id', '=', 'user_list_series.series_id')
							.select('user_list_series_lang.lang');
						const formats = eb
							.selectFrom('user_list_series_format')
							.whereRef('user_list_series_format.user_id', '=', 'user_list_series.user_id')
							.whereRef('user_list_series_format.series_id', '=', 'user_list_series.series_id')
							.select('user_list_series_format.format');
						return eb.and([
							eb.or([eb.not(eb.exists(languages)), eb('release.lang', 'in', languages)]),
							eb.or([eb.not(eb.exists(formats)), eb('release.format', 'in', formats)]),
						]);
					})
					// This keeps EXISTS correlated for the homepage's limited date scan, but also allows semi joins for counts
					.$if(page === 'home', (qb) => qb.offset(0)),
			),
		);
	}

	if (form.data.minDate) {
		query = query.where('release.release_date', '>=', dateStringToNumber(form.data.minDate));
	}
	if (form.data.maxDate) {
		query = query.where('release.release_date', '<=', dateStringToNumber(form.data.maxDate));
	}

	return { query, q, useQuery };
}

export async function getReleases(
	params: ReleaseQueryParams & { currentPage: number; limit: number },
) {
	const { currentPage, db, form, limit } = params;

	const filteredReleases = buildFilteredReleases(params, 'releases');
	const { q, useQuery } = filteredReleases;

	let query = filteredReleases.query;

	const publishers = form.data.p.length
		? await db
				.selectFrom('publisher')
				.where('publisher.hidden', '=', false)
				.where('publisher.id', 'in', form.data.p)
				.select(['publisher.id', 'publisher.name', 'publisher.romaji'])
				.execute()
		: [];

	publishers.sort((a, b) => form.data.p.indexOf(a.id) - form.data.p.indexOf(b.id));

	const formObj = await superValidate(
		{ ...form.data, p: publishers },
		zod4(releaseFiltersObjSchema),
	);

	const sort = form.data.sort;
	if (sort === 'Title asc') {
		query = query.orderBy(
			(eb) => eb.fn.coalesce('release.romaji', 'release.title'),
			(ob) => ob.collate('numeric').asc(),
		);
	} else if (sort === 'Title desc') {
		query = query.orderBy(
			(eb) => eb.fn.coalesce('release.romaji', 'release.title'),
			(ob) => ob.collate('numeric').desc(),
		);
	} else if (sort === 'Release date asc') {
		query = query.orderBy('release.release_date', 'asc');
	} else if (sort === 'Release date desc') {
		query = query.orderBy('release.release_date', 'desc');
	} else if (sort === 'Pages asc') {
		query = query.orderBy('release.pages', 'asc');
	} else if (sort === 'Pages desc') {
		query = query.orderBy('release.pages', (ob) => ob.desc().nullsLast());
	} else if (sort.startsWith('Relevance') && useQuery) {
		const orderByDirection = sort.split(' ').slice(-1)[0] as 'asc' | 'desc';
		query = query
			.select((eb) =>
				eb
					.fn('greatest', [
						eb.fn('word_similarity', [eb.val(q), eb.ref('release.title')]),
						eb.fn('word_similarity', [eb.val(q), eb.ref('release.romaji')]),
					])
					.as('sim_score'),
			)
			.orderBy('sim_score', orderByDirection)
			.orderBy(
				(eb) => eb.fn.coalesce('release.romaji', 'release.title'),
				(ob) => ob.collate('numeric').asc(),
			);
	}

	if (
		(sort !== 'Title asc' && sort !== 'Title desc') ||
		(sort.startsWith('Relevance') && !useQuery)
	) {
		query = query.orderBy(
			(eb) => eb.fn.coalesce('release.romaji', 'release.title'),
			(ob) => ob.collate('numeric').asc(),
		);
	}

	const {
		result: releases,
		count,
		totalPages,
	} = await paginationBuilderExecuteWithCount(query, {
		limit: limit,
		page: currentPage,
	});

	return {
		releases,
		count,
		currentPage,
		totalPages,
		filtersFormObj: formObj,
	};
}

export async function getHomeReleases(params: ReleaseQueryParams & { limit: number }) {
	const { form, currentUser, limit } = params;
	const { query } = buildFilteredReleases(params, 'home');
	const orderByDirection = form.data.sort === 'Release date desc' ? 'desc' : 'asc';

	return query
		.clearSelect()
		.innerJoinLateral(
			(eb) =>
				eb
					.selectFrom('release_book')
					.innerJoin(
						withBookTitleCte(currentUser?.display_prefs.title_prefs).as('cte_book'),
						'cte_book.id',
						'release_book.book_id',
					)
					.whereRef('release_book.release_id', '=', 'release.id')
					.where('cte_book.hidden', '=', false)
					.select([
						'release_book.book_id',
						'cte_book.title',
						'cte_book.romaji',
						'cte_book.lang',
						'cte_book.c_image_id',
						'cte_book.sort_key',
					])
					.orderBy('release_book.book_id')
					.limit(1)
					.as('book'),
			(join) => join.onTrue(),
		)
		.groupBy([
			'release.release_date',
			'book.sort_key',
			'book.book_id',
			'book.title',
			'book.romaji',
			'book.lang',
			'book.c_image_id',
		])
		.select(['book.book_id', 'release.release_date', 'book.title', 'book.romaji', 'book.lang'])
		.select((eb) => [
			jsonObjectFrom(
				eb.selectFrom('image').selectAll('image').whereRef('image.id', '=', 'book.c_image_id'),
			).as('image'),
			eb.fn
				.jsonAgg(
					jsonBuildObject({
						id: eb.ref('release.id'),
						title: eb.ref('release.title'),
						romaji: eb.ref('release.romaji'),
						lang: eb.ref('release.lang'),
						format: eb.ref('release.format'),
					}),
				)
				.orderBy('release.lang')
				.orderBy('release.format')
				.orderBy('release.id')
				.as('releases'),
		])
		.orderBy('release.release_date', orderByDirection)
		.orderBy('book.sort_key', (ob) => ob.collate('numeric').asc())
		.orderBy('book.book_id')
		.limit(limit)
		.execute();
}
