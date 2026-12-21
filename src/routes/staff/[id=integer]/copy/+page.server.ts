import { revisionSchema, staffSchema } from '#lib/server/zod/schema.ts';
import { error, redirect } from '@sveltejs/kit';
import { zod4 } from 'sveltekit-superforms/adapters';
import { hasAddPerms, hasVisibilityPerms } from '#lib/db/permissions.ts';
import { DBStaff } from '#lib/server/db/staff/staff.ts';
import { db } from '#lib/server/db/db.ts';
import { buildRedirectUrl } from '#lib/utils/url.ts';
import { getCurrentVisibilityStatus } from '#lib/server/db/dbHelpers.ts';
import { superValidate } from 'sveltekit-superforms';

export const load = async ({ params, locals, url }) => {
	if (!locals.user) {
		redirect(302, buildRedirectUrl(url, '/login'));
	}

	const id = params.id;
	const staffId = Number(id);
	let staff;

	const dbStaff = DBStaff.fromDB(db, locals.user);
	const revision = await superValidate(url, zod4(revisionSchema));
	if (revision.valid && revision.data.revision) {
		staff = await dbStaff
			.getStaffHistOneEdit({
				id: staffId,
				revision: revision.data.revision,
			})
			.executeTakeFirst();
	} else {
		staff = await dbStaff.getStaffOneEdit(staffId).executeTakeFirst();
	}

	if (!staff) {
		error(404);
	}

	const visibilityStatus = getCurrentVisibilityStatus(staff);

	if (visibilityStatus.locked || visibilityStatus.hidden) {
		if (!hasVisibilityPerms(locals.user)) {
			error(403);
		}
	}
	if (!hasAddPerms(locals.user)) {
		error(403, 'Forbidden', { missingPerm: 'add' });
	}

	const form = await superValidate({ ...staff }, zod4(staffSchema), {
		errors: false,
	});

	return { staff, form };
};
