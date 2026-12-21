import { addCharacterBetweenString } from '#lib/db/match.ts';
import { db } from '#lib/server/db/db.ts';
import { paginationBuilderExecuteWithCount } from '#lib/server/db/dbHelpers.ts';
import { pageSchema, qSchema } from '#lib/server/zod/schema.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

export const load = async ({ url }) => {
	const page = await superValidate(url, zod4(pageSchema));
	const qS = await superValidate(url, zod4(qSchema));

	const currentPage = page.data.page;
	const q = qS.data.q;

	let query = db
		.selectFrom('tag')
		.leftJoin('series_tag', 'series_tag.tag_id', 'tag.id')
		.selectAll('tag')
		.select((eb) => eb.fn.count('series_tag.series_id').as('count'))
		.groupBy('tag.id')
		.orderBy('count', 'desc');
	if (q) {
		query = query.where('tag.name', 'ilike', `%${addCharacterBetweenString(q, '%')}%`);
	}

	const {
		result: tags,
		count,
		totalPages,
	} = await paginationBuilderExecuteWithCount(query, {
		limit: 24,
		page: currentPage,
	});

	return {
		tags,
		count,
		totalPages,
		currentPage,
	};
};
