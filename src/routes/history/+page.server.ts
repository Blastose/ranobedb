import { DBChanges, historyItemsPerPage } from '#lib/server/db/change/change.ts';
import { db } from '#lib/server/db/db.ts';
import { paginationBuilderExecuteWithCount } from '#lib/server/db/dbHelpers.ts';
import { historyFiltersSchema, pageSchema } from '#lib/server/zod/schema.ts';
import { error } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

export const load = async ({ url, locals }) => {
	const page = await superValidate(url, zod4(pageSchema));
	const currentPage = page.data.page;

	const form = await superValidate(url, zod4(historyFiltersSchema));

	if (!form.valid) {
		error(400);
	}

	const changesQuery = new DBChanges(db).getChangesAll({ user: locals.user, filters: form.data });

	const {
		result: changes,
		count,
		totalPages,
	} = await paginationBuilderExecuteWithCount(
		changesQuery,
		{
			limit: historyItemsPerPage,
			page: currentPage,
		},
		changesQuery
			.clearSelect()
			.clearOrderBy()
			.select((eb) => eb.fn.count<string>('change.id').as('count')),
		true,
	);

	return { form, changes, count, currentPage, totalPages };
};
