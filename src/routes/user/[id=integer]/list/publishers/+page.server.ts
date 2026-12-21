import { db } from '#lib/server/db/db.ts';
import { getPublishers } from '#lib/server/db/publishers/query.ts';
import { getUserListCounts } from '#lib/server/db/user/list.ts';
import { profilePrivateError } from '#lib/server/db/user/profile-private-error.ts';
import { DBUsers } from '#lib/server/db/user/user.ts';
import { pageSchema, publishersFiltersSchema, qSchema } from '#lib/server/zod/schema.ts';
import { error } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

export const load = async ({ params, locals, url }) => {
	const userIdNumeric = Number(params.id);
	const page = await superValidate(url, zod4(pageSchema));
	const currentPage = page.data.page;
	const qS = await superValidate(url, zod4(qSchema));
	const q = qS.data.q;
	const form = await superValidate(url, zod4(publishersFiltersSchema));

	const listUser = await new DBUsers(db).getUserByIdNumbericSafe(userIdNumeric);

	if (!listUser) {
		error(404);
	}

	const isMyList = locals.user?.id_numeric === userIdNumeric;
	await profilePrivateError({ routeUser: listUser, currentUser: locals.user });

	const [res, listCounts] = await Promise.all([
		getPublishers({
			currentPage,
			db,
			q,
			currentUser: locals.user,
			listUser: listUser,
			limit: 40,
			form,
		}),
		getUserListCounts({ userId: listUser.id }),
	]);

	return {
		isMyList,
		listUser,
		publishers: res.publishers,
		count: res.count,
		currentPage: res.currentPage,
		totalPages: res.totalPages,
		listCounts,
		filtersFormObj: form,
	};
};
