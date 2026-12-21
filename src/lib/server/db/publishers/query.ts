import { sql, type Kysely } from 'kysely';
import type { DB } from '../dbTypes';
import type { User } from '#lib/server/lucia/lucia.ts';
import { paginationBuilderExecuteWithCount } from '../dbHelpers';
import { DBPublishers } from './publishers';
import { escapeRegex } from '#lib/db/match.ts';
import type { publishersFiltersSchema } from '#lib/server/zod/schema.ts';
import type { Infer, SuperValidated } from 'sveltekit-superforms';

export async function getPublishers(params: {
	currentPage: number;
	q: string | undefined | null;
	db: Kysely<DB>;
	currentUser: User | null;
	listUser: Pick<User, 'id'> | null;
	limit: number;
	form: SuperValidated<Infer<typeof publishersFiltersSchema>>;
}) {
	const { currentPage, q, db, currentUser, limit, listUser, form } = params;

	const dbPublishers = DBPublishers.fromDB(db, currentUser);

	let query = dbPublishers
		.getPublishers()
		.clearSelect()
		.where('publisher.hidden', '=', false)
		.select(['publisher.id', 'publisher.name', 'publisher.romaji', 'publisher.lang']);

	if (listUser) {
		query = query
			.innerJoin('user_list_publisher', 'user_list_publisher.publisher_id', 'publisher.id')
			.where('user_list_publisher.user_id', '=', listUser.id);
	}

	if (q) {
		query = query
			.where((eb) =>
				eb.or([
					eb.and([
						eb(
							eb.fn('greatest', [
								eb.fn('word_similarity', [eb.val(q), eb.ref('publisher.name')]),
								eb.fn('word_similarity', [eb.val(q), eb.ref('publisher.romaji')]),
							]),
							'>',
							0.3,
						),
						eb.or([
							eb(eb.val(q), sql.raw('<%'), eb.ref('publisher.name')).$castTo<boolean>(),
							eb(eb.val(q), sql.raw('<%'), eb.ref('publisher.romaji')).$castTo<boolean>(),
						]),
					]),
					eb.fn<boolean>('regexp_like', [
						'publisher.aliases',
						eb.val(`^${escapeRegex(q)}$`),
						eb.val('im'),
					]),
				]),
			)
			.select((eb) =>
				eb
					.case()
					.when(
						eb.fn<boolean>('regexp_like', [
							'publisher.aliases',
							eb.val(`^${escapeRegex(q)}$`),
							eb.val('im'),
						]),
					)
					.then(1)
					.else(
						eb.fn('greatest', [
							eb.fn('word_similarity', [eb.val(q), eb.ref('publisher.name')]),
							eb.fn('word_similarity', [eb.val(q), eb.ref('publisher.romaji')]),
						]),
					)
					.end()
					.as('sim_score'),
			)
			.orderBy('sim_score', 'desc');
	}

	const useLangFilters = form.data.lang.length > 0;
	if (useLangFilters) {
		query = query.where((eb) => {
			const filters = form.data.lang.map((lang) => eb('publisher.lang', '=', lang));
			return eb.or(filters);
		});
	}

	if (form.data.sort === 'Name desc') {
		query = query.orderBy((eb) => eb.fn.coalesce('publisher.romaji', 'publisher.name'), 'desc');
	} else {
		query = query.orderBy((eb) => eb.fn.coalesce('publisher.romaji', 'publisher.name'), 'asc');
	}

	const {
		result: publishers,
		count,
		totalPages,
	} = await paginationBuilderExecuteWithCount(query, {
		limit: limit,
		page: currentPage,
	});

	return {
		publishers,
		count,
		currentPage,
		totalPages,
	};
}
