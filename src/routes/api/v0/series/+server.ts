import { db } from '#lib/server/db/db.ts';
import { pageSchema, qSchema, seriesFiltersSchema } from '#lib/server/zod/schema.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { RequestHandler } from './$types';
import { getSeries } from '#lib/server/db/series/query.ts';

async function get(params: { url: URL; locals: App.Locals }) {
	const { url, locals } = params;
	const page = await superValidate(url, zod4(pageSchema));
	const qS = await superValidate(url, zod4(qSchema));
	const form = await superValidate(url, zod4(seriesFiltersSchema));

	const currentPage = page.data.page;
	const q = qS.data.q;

	const res = await getSeries({
		currentPage,
		db,
		q,
		url,
		listUser: null,
		currentUser: locals.user,
		form,
		limit: form.data.limit,
	});

	return {
		series: res.series,
		count: res.count,
		currentPage: res.currentPage,
		totalPages: res.totalPages,
	};
}

export type SeriesApi = Awaited<ReturnType<typeof get>>;

export const GET: RequestHandler = async ({ url, locals }) => {
	return Response.json(await get({ url, locals }));
};
