import { seriesSchema } from '#lib/server/zod/schema.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import { message, setError, superValidate } from 'sveltekit-superforms';
import { redirect as flashRedirect } from 'sveltekit-flash-message/server';
import { zod4 } from 'sveltekit-superforms/adapters';
import pkg from 'pg';
import { hasAddPerms } from '#lib/db/permissions.ts';
import { DBSeriesActions } from '#lib/server/db/series/actions.ts';
import { ChangePermissionError } from '#lib/server/db/errors/errors.ts';
import { db } from '#lib/server/db/db.ts';
import { buildRedirectUrl } from '#lib/utils/url.ts';
import { dbItemActionsLimiter, isLimited } from '#lib/server/rate-limiter/rate-limiter.ts';
const { DatabaseError } = pkg;

export const load = async ({ locals, url }) => {
	if (!locals.user) {
		redirect(302, buildRedirectUrl(url, '/login'));
	}

	if (!hasAddPerms(locals.user)) {
		error(403, 'Forbidden', { missingPerm: 'add' });
	}

	const form = await superValidate(
		{
			titles: [
				{
					lang: 'ja',
					official: true,
					title: '',
					romaji: '',
				},
			],
			olang: 'ja',
		},
		zod4(seriesSchema),
		{
			errors: false,
		},
	);

	return { form };
};

export const actions = {
	default: async (event) => {
		const { request, locals, cookies } = event;
		if (!locals.user) return fail(401);

		const form = await superValidate(request, zod4(seriesSchema));
		if (!hasAddPerms(locals.user)) {
			return fail(403, { form });
		}

		if (!form.valid) {
			return fail(400, { form });
		}

		if (await isLimited(dbItemActionsLimiter, event)) {
			return message(
				form,
				{ type: 'error', text: 'Too many attempts; Please wait 10 seconds' },
				{ status: 429 },
			);
		}

		let newSeriesId: number | undefined = undefined;
		const dbSeriesActions = DBSeriesActions.fromDB(db);
		try {
			newSeriesId = await dbSeriesActions.addSeries({ series: form.data }, locals.user);
		} catch (e) {
			console.log(e);
			if (e instanceof DatabaseError) {
				if (
					e.code === '23505' &&
					e.table === 'series_book' &&
					e.constraint === 'series_book_pkey'
				) {
					return setError(
						form,
						'books._errors',
						'Duplicate books in form. Remove duplicates and try again',
					);
				} else if (
					e.code === '23505' &&
					e.table === 'series_title' &&
					e.constraint === 'series_title_pkey'
				) {
					return setError(
						form,
						'titles._errors',
						'Duplicate titles in form. Remove duplicates and try again',
					);
				} else if (
					e.code === '23505' &&
					e.table === 'series_relation' &&
					e.constraint === 'series_relation_pkey'
				) {
					return setError(
						form,
						'child_series._errors',
						'Duplicate series relations in form. Remove duplicates and try again',
					);
				}
			} else if (e instanceof ChangePermissionError) {
				return fail(403, { form });
			}
		}

		if (newSeriesId) {
			flashRedirect(
				303,
				`/series/${newSeriesId}`,
				{ type: 'success', message: 'Successfully added series!' },
				cookies,
			);
		}
		return fail(400, { form });
	},
};
