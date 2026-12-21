import { db } from '#lib/server/db/db.ts';
import { pageSchema, qSchema, releaseFiltersSchema } from '#lib/server/zod/schema.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { RequestHandler } from './$types';
import { getReleases } from '#lib/server/db/releases/query.ts';

async function get(params: { url: URL; locals: App.Locals }) {
	const { url, locals } = params;
	const page = await superValidate(url, zod4(pageSchema));
	const qS = await superValidate(url, zod4(qSchema));

	const currentPage = page.data.page;
	const q = qS.data.q;

	const form = await superValidate(url, zod4(releaseFiltersSchema));

	const res = await getReleases({
		currentPage,
		db,
		q,
		listUser: locals.user,
		currentUser: locals.user,
		form,
		limit: form.data.limit,
	});

	return {
		releases: res.releases,
		count: res.count,
		currentPage: res.currentPage,
		totalPages: res.totalPages,
	};
}

export type ReleasesApi = Awaited<ReturnType<typeof get>>;

export const GET: RequestHandler = async ({ url, locals }) => {
	return Response.json(await get({ url, locals }));
};
