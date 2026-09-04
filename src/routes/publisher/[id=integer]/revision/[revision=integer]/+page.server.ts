import { DBChanges } from '#lib/server/db/change/change.ts';
import { hasVisibilityPerms } from '#lib/db/permissions.ts';
import { error, redirect } from '@sveltejs/kit';
import { getCurrentVisibilityStatus } from '#lib/server/db/dbHelpers.ts';
import { DBPublishers } from '#lib/server/db/publishers/publishers.ts';
import { type Diff } from '#lib/components/history/utils.ts';
import { db } from '#lib/server/db/db.ts';
import { getDisplayPrefsUser } from '#lib/display/prefs.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { pageSchema, publisherTabsSchema } from '#lib/server/zod/schema.ts';
import { getPublisherDiffs } from '#lib/server/db/publishers/diff.ts';

export const load = async ({ params, locals, url }) => {
	const page = await superValidate(url, zod4(pageSchema));
	const currentPage = page.data.page;
	const id = params.id;
	const svTab = await superValidate(url, zod4(publisherTabsSchema));
	const tab = svTab.data.tab;
	const publisherId = Number(id);
	const revision = Number(params.revision);
	const previousRevision = revision - 1;

	const dbPublishers = DBPublishers.fromDB(db, locals.user);
	const publisherPromise = dbPublishers
		.getPublisherHist({
			id: publisherId,
			revision: revision,
		})
		.executeTakeFirst();
	const changesPromise = new DBChanges(db)
		.getChanges('publisher', publisherId, [previousRevision, revision, revision + 1])
		.execute();

	const [publisher, changes, currentPublisherVisibility] = await Promise.all([
		publisherPromise,
		changesPromise,
		db
			.selectFrom('publisher')
			.where('publisher.id', '=', publisherId)
			.select(['hidden', 'locked'])
			.executeTakeFirst(),
	]);

	const prevChange = changes.find((i) => i.revision === previousRevision);
	const change = changes.find((i) => i.revision === revision)!;
	const nextChange = changes.find((i) => i.revision === revision + 1);

	if (!publisher || !currentPublisherVisibility) {
		error(404);
	}

	const visibilityStatus = getCurrentVisibilityStatus(currentPublisherVisibility);

	if (visibilityStatus.hidden) {
		if (!locals.user || (locals.user && !hasVisibilityPerms(locals.user))) {
			// TODO simplier to just redirect, but might want to change it to return data to the page instead
			redirect(302, `/publisher/${publisherId}`);
		}
	}
	let diffs: Diff[] = [];
	const displayPrefs = getDisplayPrefsUser(locals?.user);
	if (previousRevision > 0) {
		const [prevPublisherHistEdit, publisherHistEdit] = await Promise.all([
			dbPublishers
				.getPublisherHistEdit({
					id: publisherId,
					revision: previousRevision,
				})
				.executeTakeFirst(),
			dbPublishers.getPublisherHistEdit({ id: publisherId, revision }).executeTakeFirst(),
		]);
		if (!prevPublisherHistEdit || !publisherHistEdit) {
			error(404);
		}
		diffs = getPublisherDiffs({ prevPublisherHistEdit, publisherHistEdit, displayPrefs });
	}

	const { count, totalPages, works } = await dbPublishers.getWorksPaged({
		id: publisherId,
		currentPage,
		tab,
	});

	return {
		publisherId,
		publisher,
		works,
		count,
		totalPages,
		currentPage,
		diffs,
		revision: { revision, previousRevision },
		changes: { prevChange, change, nextChange },
		currentItemVisibility: currentPublisherVisibility,
	};
};
