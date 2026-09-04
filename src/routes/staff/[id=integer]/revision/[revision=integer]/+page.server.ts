import { DBChanges } from '#lib/server/db/change/change.ts';
import { hasVisibilityPerms } from '#lib/db/permissions.ts';
import { error, redirect } from '@sveltejs/kit';
import { getCurrentVisibilityStatus } from '#lib/server/db/dbHelpers.ts';
import { DBStaff } from '#lib/server/db/staff/staff.ts';
import { db } from '#lib/server/db/db.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { pageSchema, staffTabsSchema } from '#lib/server/zod/schema.ts';
import { type Diff } from '#lib/components/history/utils.ts';
import { getStaffDiffs } from '#lib/server/db/staff/diff.ts';

export const load = async ({ params, locals, url }) => {
	const page = await superValidate(url, zod4(pageSchema));
	const currentPage = page.data.page;
	const id = params.id;
	const svTab = await superValidate(url, zod4(staffTabsSchema));
	const tab = svTab.data.tab;
	const staffId = Number(id);
	const revision = Number(params.revision);
	const previousRevision = revision - 1;

	const dbStaff = DBStaff.fromDB(db, locals.user);
	const staffPromise = dbStaff
		.getStaffHistOne({ id: staffId, revision: revision })
		.executeTakeFirst();
	const changesPromise = new DBChanges(db)
		.getChanges('staff', staffId, [previousRevision, revision, revision + 1])
		.execute();

	const [staff, changes, currentStaffVisibility] = await Promise.all([
		staffPromise,
		changesPromise,
		db
			.selectFrom('staff')
			.where('staff.id', '=', staffId)
			.select(['hidden', 'locked'])
			.executeTakeFirst(),
	]);

	const prevChange = changes.find((i) => i.revision === previousRevision);
	const change = changes.find((i) => i.revision === revision)!;
	const nextChange = changes.find((i) => i.revision === revision + 1);

	if (!staff || !currentStaffVisibility) {
		error(404);
	}

	const visibilityStatus = getCurrentVisibilityStatus(currentStaffVisibility);

	if (visibilityStatus.hidden) {
		if (!locals.user || (locals.user && !hasVisibilityPerms(locals.user))) {
			// TODO simplier to just redirect, but might want to change it to return data to the page instead
			redirect(302, `/staff/${staffId}`);
		}
	}
	let diffs: Diff[] = [];
	if (previousRevision > 0) {
		const [prevStaffHistEdit, staffHistEdit] = await Promise.all([
			dbStaff
				.getStaffHistOneEdit({
					id: staffId,
					revision: previousRevision,
				})
				.executeTakeFirst(),
			dbStaff.getStaffHistOneEdit({ id: staffId, revision }).executeTakeFirst(),
		]);
		if (!prevStaffHistEdit || !staffHistEdit) {
			error(404);
		}
		diffs = getStaffDiffs({ prevStaffHistEdit, staffHistEdit });
	}

	const { count, totalPages, works } = await dbStaff.getWorksPaged({
		id: staffId,
		currentPage,
		tab,
	});
	return {
		staffId,
		staff,
		works,
		diffs,
		count,
		currentPage,
		totalPages,
		revision: { revision, previousRevision },
		changes: { prevChange, change, nextChange },
		currentItemVisibility: currentStaffVisibility,
	};
};
