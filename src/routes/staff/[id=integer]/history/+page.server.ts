import { DBChanges, historyItemsPerPage } from '#lib/server/db/change/change.ts';
import { db } from '#lib/server/db/db.ts';
import { paginationBuilderExecuteWithCount } from '#lib/server/db/dbHelpers.ts';
import { DBStaff } from '#lib/server/db/staff/staff.ts';
import { pageSchema } from '#lib/server/zod/schema.ts';
import { error } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

export const load = async ({ params, locals, url }) => {
	const id = params.id;
	const staffId = Number(id);
	const page = await superValidate(url, zod4(pageSchema));
	const currentPage = page.data.page;

	const {
		result: changes,
		count,
		totalPages,
	} = await paginationBuilderExecuteWithCount(new DBChanges(db).getChanges('staff', staffId), {
		limit: historyItemsPerPage,
		page: currentPage,
	});
	const dbStaff = DBStaff.fromDB(db, locals.user);
	const staff = await dbStaff
		.getStaffOne(staffId)
		.clearSelect()
		.select(['staff_alias.name', 'staff_alias.romaji'])
		.executeTakeFirstOrThrow();
	if (!staff) {
		error(404);
	}

	return { changes, staff, count, currentPage, totalPages };
};
