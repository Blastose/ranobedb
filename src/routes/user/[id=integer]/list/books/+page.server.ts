import { getBooks } from '#lib/server/db/books/query.ts';
import { db } from '#lib/server/db/db.ts';
import { getUserLabelCounts, getUserListCounts } from '#lib/server/db/user/list.ts';
import { profilePrivateError } from '#lib/server/db/user/profile-private-error.ts';
import { DBUsers } from '#lib/server/db/user/user.ts';
import {
	listLabelsSchema,
	pageSchema,
	qSchema,
	bookFiltersSchema,
	bookListSchema,
	listFiltersSchema,
} from '#lib/server/zod/schema.ts';
import { error } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { getSavedFilters, getDefaultSavedFilter } from '#lib/server/db/user/saved-filters.ts';

export const load = async ({ url, params, locals }) => {
	const userIdNumeric = Number(params.id);
	const page = await superValidate(url, zod4(pageSchema));
	const qS = await superValidate(url, zod4(qSchema));
	const book_list = await superValidate(url, zod4(bookListSchema));

	const listUser = await new DBUsers(db).getUserByIdNumbericSafe(userIdNumeric);

	if (!listUser) {
		error(404);
	}

	const isMyList = locals.user?.id_numeric === userIdNumeric;
	await profilePrivateError({ routeUser: listUser, currentUser: locals.user });

	const currentPage = page.data.page;
	const q = qS.data.q;

	const userListFilters = await getDefaultSavedFilter(listUser.id, 'book', true);

	const book_list_filter_user = userListFilters?.filters;
	const listFilters =
		book_list.data.booklist && book_list_filter_user
			? new URLSearchParams(book_list_filter_user)
			: url;

	const listLabels = await superValidate(listFilters, zod4(listLabelsSchema));
	const labels = listLabels.valid ? listLabels.data.l : [];

	const form = await superValidate(listFilters, zod4(bookFiltersSchema));
	form.data.list = 'In my list';

	const userLabelCounts = await getUserLabelCounts(listUser.id).execute();
	const userCustLabelCounts = await getUserLabelCounts(listUser.id, 11, 99).execute();

	const savedFilters =
		locals.user?.id === listUser.id ? await getSavedFilters(locals.user.id, 'book', true) : [];

	const urlSearchForm = await superValidate(
		{ filters: url.search, target: 'book', is_list: true },
		zod4(listFiltersSchema),
		{ errors: false },
	);

	const [res, listCounts] = await Promise.all([
		getBooks({
			currentPage,
			db,
			q,
			url: listFilters,
			listUser: listUser,
			currentUser: locals.user,
			form,
			limit: 24,
			isList: true,
		}),
		getUserListCounts({ userId: listUser.id }),
	]);

	return {
		books: res.books,
		count: res.count,
		currentPage: res.currentPage,
		totalPages: res.totalPages,
		userLabelCounts,
		userCustLabelCounts,
		isMyList,
		listUser,
		labels,
		listCounts,
		allCustLabels: res.allCustLabels,
		filtersFormObj: res.filtersFormObj,
		urlSearchForm,
		savedFilters,
	};
};
