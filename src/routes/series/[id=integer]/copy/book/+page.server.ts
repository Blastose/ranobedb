import { bookSchema, revisionSchema } from '#lib/server/zod/schema.ts';
import { error, redirect } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { hasAddPerms, hasVisibilityPerms } from '#lib/db/permissions.ts';
import { getCurrentVisibilityStatus } from '#lib/server/db/dbHelpers.ts';
import { DBSeries } from '#lib/server/db/series/series.ts';
import { db } from '#lib/server/db/db.ts';
import { buildRedirectUrl } from '#lib/utils/url.ts';

export const load = async ({ params, locals, url }) => {
	if (!locals.user) {
		redirect(302, buildRedirectUrl(url, '/login'));
	}

	const id = params.id;
	const seriesId = Number(id);
	let series;

	const dbSeries = DBSeries.fromDB(db, locals.user);
	const revision = await superValidate(url, zod4(revisionSchema));
	if (revision.valid && revision.data.revision) {
		series = await dbSeries
			.getSeriesHistOneEdit({
				id: seriesId,
				revision: revision.data.revision,
			})
			.executeTakeFirst();
	} else {
		series = await dbSeries.getSeriesOneEdit(seriesId).executeTakeFirst();
	}

	if (!series) {
		error(404);
	}

	const visibilityStatus = getCurrentVisibilityStatus(series);

	if (visibilityStatus.locked || visibilityStatus.hidden) {
		if (!hasVisibilityPerms(locals.user)) {
			error(403);
		}
	}
	if (!hasAddPerms(locals.user)) {
		error(403, 'Forbidden', { missingPerm: 'add' });
	}

	const form = await superValidate(
		{
			description: series.description,
			olang: series.olang,
			titles: series.titles,
			editions: [
				{
					staff: [],
					lang: null,
					title: 'Original edition',
				},
			],
		},
		zod4(bookSchema),
		{
			errors: false,
		},
	);

	return { series, form };
};
