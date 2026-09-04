import { addCharacterBetweenString } from '#lib/db/match.ts';
import { db } from '#lib/server/db/db.ts';
import { paginationBuilderExecuteWithCount } from '#lib/server/db/dbHelpers.ts';
import { pageSchema, qSchema } from '#lib/server/zod/schema.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { RequestHandler } from './$types';

async function get(params: { url: URL }) {
	const { url } = params;
	const page = await superValidate(url, zod4(pageSchema));
	const qS = await superValidate(url, zod4(qSchema));

	const currentPage = page.data.page;
	const q = qS.data.q;

	let query = db
		.selectFrom('tag')
		.selectAll('tag')
		.select((eb) => eb.fn.count('tag.id').as('count'))
		.innerJoin('series_tag', 'series_tag.tag_id', 'tag.id')
		.groupBy('tag.id')
		.orderBy('count', 'desc');
	if (q) {
		query = query.where((eb) =>
			eb.or([
				eb('tag.name', 'ilike', `%${addCharacterBetweenString(q, '%')}%`),
				eb('tag.id', '=', Number(q)),
			]),
		);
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
}

export type TagsApi = Awaited<ReturnType<typeof get>>;

export const GET: RequestHandler = async ({ url }) => {
	return Response.json(await get({ url }));
};
