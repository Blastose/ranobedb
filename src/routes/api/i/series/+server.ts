import type { RequestHandler } from '@sveltejs/kit';
import { db } from '#lib/server/db/db.ts';
import { superValidate } from 'sveltekit-superforms';
import { searchNameSchema } from '#lib/server/zod/schema.ts';
import { zod4 } from 'sveltekit-superforms/adapters';
import { withSeriesTitleCte } from '#lib/server/db/series/series.ts';
import type { User } from '#lib/server/lucia/lucia.ts';
import { escapeRegex } from '#lib/db/match.ts';
import { seriesSearch } from '#lib/server/db/series/search.ts';

async function getSeriesByTitle(title: string, titleAsNumber: number, user: User | null) {
	return await db
		.with('cte_series', () =>
			withSeriesTitleCte(user?.display_prefs.title_prefs).where(
				'series.id',
				'in',
				seriesSearch(title, titleAsNumber),
			),
		)
		.selectFrom('cte_series')
		.select(['cte_series.title as name', 'cte_series.id', 'cte_series.romaji', 'cte_series.lang'])
		.where('cte_series.hidden', '=', false)
		.select((eb) =>
			eb
				.selectFrom('series_title')
				.whereRef('series_title.series_id', '=', 'cte_series.id')
				.select((eb) =>
					eb.fn
						.max(
							eb
								.case()
								.when(
									eb.or([
										eb('series_title.title', 'ilike', title ?? ''),
										eb('series_title.romaji', 'ilike', title ?? ''),
									]),
								)
								.then(2)
								.when(
									eb.fn('regexp_like', [
										'cte_series.aliases',
										eb.val(`^${escapeRegex(title)}$`),
										eb.val('im'),
									]),
								)
								.then(1)
								.else(
									eb.fn('greatest', [
										eb.fn('word_similarity', [eb.val(title), eb.ref('series_title.title')]),
										eb.fn('word_similarity', [eb.val(title), eb.ref('series_title.romaji')]),
									]),
								)
								.end(),
						)
						.as('sim_score'),
				)
				.as('sim_score'),
		)
		.orderBy('sim_score', 'desc')
		.orderBy(
			(eb) => eb.ref('cte_series.sort_key'),
			(ob) => ob.collate('numeric').asc(),
		)
		.limit(16)
		.execute();
}
export type ApiSeries = Awaited<ReturnType<typeof getSeriesByTitle>>;

export const GET: RequestHandler = async ({ url, locals }) => {
	const form = await superValidate(url.searchParams, zod4(searchNameSchema));
	if (!form.valid) {
		return Response.json([]);
	}

	const nameAsNumber = Number(form.data.name);
	const name = form.data.name;

	const s = await getSeriesByTitle(name, nameAsNumber, locals.user);
	return Response.json(s);
};
